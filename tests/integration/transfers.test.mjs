// Sending money, against a pretend Paystack: two people, one second step, one send, books only when the bank confirms.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.PAYSTACK_SECRET_KEY = "sk_test_payments";
process.env.PAYSTACK_TRANSFER_KEY = "sk_test_sending";
process.env.MFA_ENCRYPTION_KEY ||= "k".repeat(40);
process.env.LINK_SECRET ||= "l".repeat(40);
const { db } = await import("../../lib/firebase-admin.js");
const { signSession } = await import("../../lib/jwt.js");
const { bookedIn, loadTransactions } = await import("../../lib/money-page.js");
const { hotp, stepOf } = await import("../../lib/core/totp.js");
const mfa = await import("../../lib/mfa.js");
const { normalizeStaff } = await import("../../lib/core/roles.js");
const { loadNeeds } = await import("../../lib/needs.js");
const { approveTransfer, getTransfer, checkTransfer } = await import("../../lib/transfers.js");
const { approvalToken, loadTransfer, loadSend, loadSendSetup } = await import("../../lib/transfers-page.js");
const { loadPaystack, comparePaystack } = await import("../../lib/paystack-page.js");
const api = await import("../../app/api/admin/transfers/route.js");
const hook = await import("../../app/api/paystack/webhook/route.js");
const gate = await import("../../app/api/paystack/transfer-approval/route.js");

const google = globalThis.fetch;
const res = (status, body) => new Response(JSON.stringify(body), { status });
const pay = { balance: 50000000, sent: [], answer: "pending", verify: {}, recipients: 0 };
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url?.url || url));
  if (u.host !== "api.paystack.co") return google(url, opts);
  const ok = (data) => res(200, { status: true, data });
  if (u.pathname === "/balance") return ok([{ currency: "NGN", balance: pay.balance }]);
  if (u.pathname === "/bank/resolve")
    return u.searchParams.get("account_number") === "0000000000"
      ? res(422, { status: false, message: "Could not resolve account name" })
      : ok({ account_name: "KADUNA PAPER LTD" });
  if (u.pathname === "/bank") return ok([{ name: "Jaiz Bank", code: "301" }]);
  if (u.pathname === "/transferrecipient") {
    pay.recipients++;
    return ok({ recipient_code: "RCP_1" });
  }
  if (u.pathname === "/transfer" && opts.method === "POST") {
    assert.match(opts.headers.authorization || opts.headers.Authorization, /sk_test_sending$/);
    const b = JSON.parse(opts.body);
    pay.sent.push(b);
    if (pay.answer === "timeout") throw new Error("network");
    if (pay.answer === "refuse") return res(400, { status: false, message: "Your balance is not enough" });
    return ok({ status: pay.answer, transfer_code: "TRF_1", reference: b.reference });
  }
  if (u.pathname.startsWith("/transfer/verify/")) {
    const v = pay.verify[u.pathname.split("/").pop()];
    return v ? ok(v) : res(404, { status: false, message: "Transfer not found" });
  }
  if (["/transaction", "/settlement", "/transfer"].includes(u.pathname)) return ok([]);
  throw new Error(`unexpected Paystack call ${u.pathname}`);
};

const secrets = {};
const person = async (uid, roles, second = true) => {
  const s = {
    email: `${uid}@x.com`,
    name: uid,
    active: true,
    director: roles.some((r) => ["ceo", "cfo"].includes(r)),
    assignments: roles.map((roleId) => ({ roleId, divisions: [] })),
    createdMs: 1,
  };
  await db().collection("staff").doc(uid).set(s);
  if (second) {
    const secret = await mfa.startEnroll(uid);
    secrets[uid] = secret;
    await mfa.confirmEnroll(uid, await hotp(secret, stepOf() - 1));
  }
  return normalizeStaff(uid, s, null);
};
const cfo = await person("salihu", ["cfo", "coo"]),
  ceo = await person("abdul", ["ceo", "cmo"]),
  finance = await person("hauwa", ["accountant"], false);
await person("ada", ["sales_support"], false);
const code = async (uid) => {
  // Each code works once: forget the last one used, as if 30 seconds had passed.
  await db().collection("staffSecurity").doc(uid).update({ lastStep: 0 });
  return hotp(secrets[uid], stepOf());
};
const as = async (uid, body) => {
  globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600);
  const r = await api.POST(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }), {});
  return { status: r.status, ...(await r.json()) };
};
const details = (amount, over = {}) => ({
  accountNumber: "0012345678",
  bankCode: "301",
  bankName: "Jaiz Bank",
  amount,
  purpose: "Paper for the shop",
  category: "Materials and supplies",
  ...over,
});
const event = async (name, data) => {
  const raw = JSON.stringify({ event: name, data });
  const sig = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(raw).digest("hex");
  const r = await hook.POST(
    new Request("http://x/hook", { method: "POST", body: raw, headers: { "x-paystack-signature": sig } })
  );
  assert.equal(r.status, 200);
};
const journal = async (id) => {
  const d = await db().collection("journals").doc(id).get();
  return d.exists ? d.data() : null;
};
const prepared = async (amount, over) => {
  const r = await as("hauwa", { action: "prepare", ...details(amount, over) });
  assert.equal(r.status, 200, r.error);
  return r.id;
};

test("the bank gives the name, and a wrong number is refused", async () => {
  const ask = { action: "name", bankCode: "301" };
  assert.equal((await as("hauwa", { ...ask, accountNumber: "0012345678" })).name, "KADUNA PAPER LTD");
  assert.match((await as("hauwa", { ...ask, accountNumber: "0000000000" })).error, /no account with this number/);
  assert.equal((await as("ada", { ...ask, accountNumber: "0012345678" })).status, 403);
  assert.equal(
    (await as("abdul", { action: "review", ...details(500) })).status,
    403,
    "the CEO approves, never prepares"
  );
});

test("review shows the fee and what is left, and saves nothing", async () => {
  const r = await as("hauwa", { action: "review", ...details(60000) });
  assert.equal(r.fee, 100);
  assert.equal(r.left, 500000 - 60000 - 100);
  assert.deepEqual(r.approvers.sort(), ["abdul", "salihu"]);
  assert.equal(r.repeat, null);
  assert.equal((await db().collection("transfers").get()).docs.length, 0);
});

test("prepared, approved by another person with a code, received, and in the books once", async () => {
  const id = await prepared(12000);
  assert.equal(pay.sent.length, 0);
  assert.equal((await as("hauwa", { action: "approve", id, code: "123456" })).status, 400, "not your own");
  assert.equal((await as("ada", { action: "approve", id, code: "1" })).status, 404, "Front Desk does not see it");
  const wrong = await as("salihu", { action: "approve", id, code: "000000" });
  assert.equal(wrong.code, "bad_code");
  assert.equal(pay.sent.length, 0);
  assert.equal((await loadTransfer(cfo, id)).canApprove, true);
  assert.ok(
    (await loadNeeds(ceo)).some((x) => x.href === `/admin/money/transfer/${id}`),
    "on Home too"
  );
  assert.ok((await loadPaystack(cfo)).needs.some((x) => x.href === `/admin/money/transfer/${id}`));

  const [x, y] = [await code("salihu"), await code("abdul")];
  const both = await Promise.allSettled([approveTransfer(cfo, id, x), approveTransfer(ceo, id, y)]);
  assert.equal(both.filter((r) => r.status === "fulfilled").length, 1, "only one of two approvals sends");
  assert.equal(pay.sent.length, 1);
  assert.deepEqual([pay.sent[0].reference, pay.sent[0].amount, pay.sent[0].recipient], [id, 1200000, "RCP_1"]);
  assert.equal((await getTransfer(id)).status, "pending", "sent is not received");
  assert.equal(await journal(`transfer-${id}`), null);
  // Their balance fell; ours waits. The comparison must not call that a difference.
  const before = await bookedIn("1020");
  pay.balance = before * 100 + 50000000;
  assert.equal((await comparePaystack(cfo)).moving, 12075);
  assert.ok((await loadTransactions(cfo)).days.flatMap((d) => d.rows).some((r) => r.status === "Being sent"));

  await event("transfer.success", { reference: id, amount: 1200000, fee_charged: 7500 });
  await event("transfer.success", { reference: id, amount: 1200000, fee_charged: 7500 });
  assert.equal((await getTransfer(id)).status, "received");
  assert.equal(before - (await bookedIn("1020")), 12075);
  assert.equal((await comparePaystack(cfo)).moving, 0);

  // The bank sends it back later: a second entry, the first one stays.
  await event("transfer.reversed", { reference: id });
  assert.equal((await getTransfer(id)).status, "reversed");
  assert.equal((await journal(`transfer-${id}`)).reversed, true);
  assert.equal(before - (await bookedIn("1020")), 75, "only the fee stays spent");
});

test("the same payment within a week is stopped until the person says it is different", async () => {
  await prepared(700);
  const r = await as("hauwa", { action: "prepare", ...details(700) });
  assert.equal(r.status, 409);
  assert.equal(r.code, "repeat");
  await prepared(700, { again: true });
});

test("no answer from Paystack: never sent twice, only asked about", async () => {
  const id = await prepared(800),
    count = pay.sent.length;
  pay.answer = "timeout";
  const r = await as("abdul", { action: "approve", id, code: await code("abdul") });
  assert.match(r.message, /Do not send it again/);
  assert.equal((await getTransfer(id)).status, "sending");
  pay.answer = "pending";
  assert.equal((await as("salihu", { action: "approve", id, code: await code("salihu") })).status, 400);
  assert.equal((await checkTransfer(id)).status, "sending", "not found yet: too early to give up");
  pay.verify[id] = { status: "success", reference: id, amount: 80000, fee_charged: 1000 };
  assert.equal((await checkTransfer(id)).status, "received");
  assert.ok(await journal(`transfer-${id}`));
  assert.equal(pay.sent.length, count + 1);
});

test("Paystack never got it: failed after ten minutes, nothing in the books", async () => {
  const id = await prepared(810);
  pay.answer = "timeout";
  await as("abdul", { action: "approve", id, code: await code("abdul") });
  pay.answer = "pending";
  await db()
    .collection("transfers")
    .doc(id)
    .update({ sentMs: Date.now() - 11 * 60000 });
  assert.equal((await checkTransfer(id)).status, "failed");
  assert.equal(await journal(`transfer-${id}`), null);
  const again = await loadSend(finance, id);
  assert.equal(again.again.amount, 810);
});

test("refused by Paystack, or too little money: nothing is marked as sent", async () => {
  const id = await prepared(820);
  pay.balance = 1000;
  assert.match((await as("abdul", { action: "approve", id, code: "0" })).error, /Nothing was sent/);
  assert.equal((await getTransfer(id)).status, "awaiting_approval");
  pay.balance = 50000000;
  pay.answer = "refuse";
  assert.equal((await as("abdul", { action: "approve", id, code: await code("abdul") })).status, 502);
  pay.answer = "pending";
  assert.equal((await getTransfer(id)).status, "failed");
});

test("refusing and withdrawing", async () => {
  const one = await prepared(830);
  await as("salihu", { action: "decline", id: one, note: "Wrong supplier" });
  assert.equal((await getTransfer(one)).status, "declined");
  const two = await prepared(840);
  await as("hauwa", { action: "decline", id: two });
  assert.equal((await getTransfer(two)).status, "withdrawn");
  assert.equal((await as("abdul", { action: "approve", id: two, code: await code("abdul") })).status, 400);
});

test("above the directors' limit both directors must approve", async () => {
  const id = await prepared(400000),
    count = pay.sent.length;
  const first = await as("abdul", { action: "approve", id, code: await code("abdul") });
  assert.match(first.message, /other director/);
  assert.equal(pay.sent.length, count);
  await as("salihu", { action: "approve", id, code: await code("salihu") });
  assert.equal(pay.sent.length, count + 1);
});

test("someone without a second step cannot approve", async () => {
  await person("musa", ["cfo"], false);
  const id = await prepared(850);
  assert.equal((await as("musa", { action: "approve", id, code: "123456" })).code, "no_mfa");
  await db().collection("staff").doc("musa").update({ active: false });
});

test("Paystack's approval question: yes only to a transfer we released, for its amount and account", async () => {
  const id = await prepared(860);
  const ask = async (body, token = approvalToken()) =>
    (await gate.POST(new Request(`http://x/a?token=${token}`, { method: "POST", body: JSON.stringify(body) }))).status;
  const q = { reference: id, amount: 86000, recipient: { details: { account_number: "0012345678" } } };
  assert.equal(await ask(q), 400, "not approved yet");
  await as("abdul", { action: "approve", id, code: await code("abdul") });
  assert.equal(await ask(q), 200);
  assert.equal(await ask({ ...q, amount: 96000 }), 400);
  assert.equal(await ask({ ...q, recipient: { details: { account_number: "9999999999" } } }), 400);
  assert.equal(await ask(q, "guess"), 400);
  assert.equal(await ask({ reference: `zgt-${"0".repeat(24)}`, amount: 100 }), 400);
  assert.ok(loadSendSetup(cfo).approvalUrl.includes(approvalToken()));
  assert.equal(loadSendSetup(finance), null);
});

test("money sent on Paystack itself is shown to a person", async () => {
  await event("transfer.success", { reference: "made-elsewhere", amount: 500000, recipient: { name: "X" } });
  const all = (await db().collection("moneyIssues").get()).docs.map((d) => d.data());
  assert.ok(all.some((i) => /outside the system/.test(i.title)));
});
