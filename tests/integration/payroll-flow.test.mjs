// A month's pay from start to end, against a pretend Paystack: prepared, sent back, approved with a code, paid once.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.PAYSTACK_SECRET_KEY = "sk_test_payments";
process.env.PAYSTACK_TRANSFER_KEY = "sk_test_sending";
process.env.MFA_ENCRYPTION_KEY ||= "k".repeat(40);
const { db } = await import("../../lib/firebase-admin.js");
const { signSession } = await import("../../lib/jwt.js");
const { hotp, stepOf } = await import("../../lib/core/totp.js");
const mfa = await import("../../lib/mfa.js");
const { normalizeStaff } = await import("../../lib/core/roles.js");
const { handleTransferEvent } = await import("../../lib/payroll.js");
const { onItsWayKobo } = await import("../../lib/transfers.js");
const { loadPayRun } = await import("../../lib/payroll-page.js");
const { loadNeeds } = await import("../../lib/needs.js");
const runs = await import("../../app/api/admin/payroll/route.js");
const profile = await import("../../app/api/admin/payroll/profile/route.js");

const google = globalThis.fetch;
const res = (status, body) => new Response(JSON.stringify(body), { status });
const pay = { balance: 0, sent: [] };
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url?.url || url));
  if (u.host !== "api.paystack.co") return google(url, opts);
  const ok = (data) => res(200, { status: true, data });
  if (u.pathname === "/balance") return ok([{ currency: "NGN", balance: pay.balance }]);
  if (u.pathname === "/bank/resolve")
    return u.searchParams.get("account_number") === "0000000000"
      ? res(422, { status: false, message: "Could not resolve account name" })
      : ok({ account_name: "REAL NAME" });
  if (u.pathname === "/transferrecipient") return ok({ recipient_code: `RCP_${Math.random()}` });
  if (u.pathname === "/transfer/bulk") {
    pay.sent.push(...JSON.parse(opts.body).transfers);
    return ok([]);
  }
  if (u.pathname.startsWith("/transfer/verify/"))
    return pay.sent.some((t) => t.reference === u.pathname.split("/").pop())
      ? ok({ status: "pending" })
      : res(404, { status: false, message: "Transfer not found" });
  throw new Error(`unexpected Paystack call ${u.pathname}`);
};
const person = async (uid, roles) => {
  const s = {
    email: `${uid}@x.com`,
    name: uid,
    active: true,
    director: true,
    assignments: roles.map((roleId) => ({ roleId, divisions: [] })),
    createdMs: 1,
  };
  await db().collection("staff").doc(uid).set(s);
  return normalizeStaff(uid, s, null);
};
const cfo = await person("salihu", ["cfo", "coo"]),
  ceo = await person("abdul", ["ceo", "cmo"]);
const secret = await mfa.startEnroll("abdul");
await mfa.confirmEnroll("abdul", await hotp(secret, stepOf() - 1));
const as = async (uid, body, api = runs) => {
  globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600);
  const r = await api.POST(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }), {});
  return { status: r.status, ...(await r.json()) };
};
const bank = (accountNumber) => ({ bankCode: "058", bankName: "GTBank", accountNumber, accountName: "TYPED" });

test("the name on a bank account comes from the bank", async () => {
  const bad = await as("salihu", { uid: "salihu", basic: 60000, bank: bank("0000000000") }, profile);
  assert.match(bad.error, /no account with this number/);
  for (const uid of ["salihu", "abdul"])
    assert.equal((await as("salihu", { uid, basic: 60000, bank: bank("0123456789") }, profile)).status, 200);
  const p = (await db().collection("payrollProfiles").doc("abdul").get()).data();
  assert.deepEqual([p.bank.accountName, p.bank.confirmed], ["REAL NAME", true]);
});

let id;
test("prepared, sent back with a reason, then sent again", async () => {
  id = (await as("salihu", { action: "run.create", month: "2026-12" })).id;
  assert.equal((await as("salihu", { action: "run.submit", id })).status, 200);
  assert.ok((await loadNeeds(ceo)).some((n) => n.title === "Approve December pay" && /₦120,000$/.test(n.sub)));
  assert.equal((await as("salihu", { action: "run.approve", id, code: "1" })).status, 403, "not what you prepared");
  assert.equal((await as("abdul", { action: "run.return", id, note: "" })).status, 400);
  await as("abdul", { action: "run.return", id, note: "Add the bonus" });
  const v = await loadPayRun(cfo, id);
  assert.deepEqual([v.run.status, v.returnNote], ["draft", "abdul: Add the bonus"]);
  await as("salihu", { action: "run.submit", id });
});

test("one approval, with a code; short of money means approved and nobody paid", async () => {
  const v = await loadPayRun(ceo, id);
  assert.equal(v.title, "December pay");
  assert.equal(v.hero.amount, 120000);
  assert.equal(v.hero.short, 120000 + 2 * 100, "with Paystack's charge for each person");
  assert.ok(v.rows.every((r) => r.status === "Ready" && r.sub === "GTBank, name confirmed"));
  assert.equal((await as("abdul", { action: "run.approve", id, code: "000000" })).code, "bad_code");
  assert.equal((await loadPayRun(ceo, id)).run.status, "pending_approval");
  const r = await as("abdul", { action: "run.approve", id, code: await hotp(secret, stepOf()) });
  assert.match(r.message, /^Approved\. Add ₦120,200 to Paystack first/);
  assert.equal(pay.sent.length, 0);
  assert.equal((await as("salihu", { action: "run.disburse", method: "paystack", id, code: "1" })).code, "no_mfa");
});

test("with enough money everyone is sent their pay once, and Paid waits for the bank", async () => {
  pay.balance = 20000000;
  await db().collection("staffSecurity").doc("abdul").update({ lastStep: 0 });
  const r = await as("abdul", { action: "run.disburse", method: "paystack", id, code: await hotp(secret, stepOf()) });
  assert.equal(r.status, 200, r.error);
  assert.equal(pay.sent.length, 2);
  assert.equal(await onItsWayKobo(), 12020000);
  await db().collection("staffSecurity").doc("abdul").update({ lastStep: 0 });
  await as("abdul", { action: "run.disburse", method: "paystack", id, code: await hotp(secret, stepOf()) });
  assert.equal(pay.sent.length, 2, "asking again sends nothing twice");
  assert.equal((await loadPayRun(ceo, id)).hero.label, "To pay 2 people");
  for (const t of pay.sent)
    await handleTransferEvent("transfer.success", { reference: t.reference, fee_charged: 10000 });
  const v = await loadPayRun(ceo, id);
  assert.deepEqual([v.run.status, v.hero.label], ["paid", "Paid to 2 people"]);
  assert.equal(await onItsWayKobo(), 0);
});
