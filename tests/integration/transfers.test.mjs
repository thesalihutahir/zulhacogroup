// Sending money, against a pretend Paystack: two people, one second step, one send, books only when the bank confirms.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { installFakeGoogle } from "./fake-firestore.mjs";

const fake = installFakeGoogle();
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
const { loadPaystack, loadRefund, comparePaystack } = await import("../../lib/paystack-page.js");
const api = await import("../../app/api/admin/transfers/route.js");
const phone = await import("../../app/api/admin/trusted-phone/route.js");
const desk = await import("../../app/api/admin/payments/route.js");
const hook = await import("../../app/api/paystack/webhook/route.js");
const gate = await import("../../app/api/paystack/transfer-approval/route.js");

const google = globalThis.fetch;
const res = (status, body) => new Response(JSON.stringify(body), { status });
const pay = { balance: 50000000, sent: [], answer: "pending", verify: {}, recipients: 0, refunds: [] };
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url?.url || url));
  if (u.host !== "api.paystack.co") return google(url, opts);
  const ok = (data) => res(200, { status: true, data });
  if (u.pathname === "/balance") return ok([{ currency: "NGN", balance: pay.balance }]);
  if (u.pathname === "/bank/resolve" && pay.limit)
    return res(429, { status: false, message: "Test mode daily limit of 3 live bank resolves exceeded." });
  if (u.pathname === "/bank/resolve" && pay.holders)
    return pay.holders[u.searchParams.get("bank_code")]
      ? ok({ account_name: pay.holders[u.searchParams.get("bank_code")] })
      : res(422, { status: false, message: "Could not resolve account name" });
  if (u.pathname === "/bank/resolve")
    return u.searchParams.get("account_number") === "0000000000"
      ? res(422, { status: false, message: "Could not resolve account name" })
      : ok({ account_name: "KADUNA PAPER LTD" });
  if (u.pathname === "/bank")
    return ok(
      [
        ["301", "Jaiz Bank"],
        ["999992", "OPay"],
        ["999991", "PalmPay"],
        ["057", "Zenith Bank"],
      ].map(([code, name]) => ({ code, name }))
    );
  if (u.pathname === "/transferrecipient" && opts.method === "POST") {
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
  if (u.pathname === "/refund" && opts.method === "POST") {
    pay.refunds.push(JSON.parse(opts.body));
    return ok({ id: pay.refunds.length });
  }
  if (["/transaction", "/settlement", "/transfer", "/transferrecipient", "/refund"].includes(u.pathname)) return ok([]);
  if (u.pathname === "/dedicated_account") return ok([]);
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
  // Paystack does not publish the shape of the question, so a wrapped one is read as well.
  assert.equal(await ask({ event: "transfer.approval", data: { ...q, id: 1 } }), 200);
  assert.equal(await ask({ data: { transfers: [q] } }), 200);
  assert.equal(await ask({ transfers: [q, { ...q, amount: 1 }] }), 400, "one wrong transfer stops the list");
  assert.equal(await ask({ ...q, recipient: "RCP_1" }), 200);
  assert.equal(await ask({ hello: 1 }), 400);
  // Paystack's own signature is enough when the address was pasted without its secret part.
  const signed = async (key) => {
    const body = JSON.stringify({ data: q });
    return (
      await gate.POST(
        new Request("http://x/a", {
          method: "POST",
          body,
          headers: { "x-paystack-signature": crypto.createHmac("sha512", key).update(body).digest("hex") },
        })
      )
    ).status;
  };
  assert.equal(await signed("sk_test_payments"), 200);
  assert.equal(await signed("someone else"), 400);
  const sees = async () => (await loadSendSetup(cfo)).checks.find((c) => c.id === "question");
  assert.equal((await sees()).ok, true);
  await ask({ ...q, amount: 96000 });
  assert.match((await sees()).note, /another amount/);
  assert.equal(await ask({ reference: `zgt-${"0".repeat(24)}`, amount: 100 }), 400);
  assert.ok((await loadSendSetup(cfo)).approvalUrl.includes(approvalToken()));
  assert.equal(await loadSendSetup(finance), null);
});

test("a test key next to a live key: nothing is sent, and the set-up page says so", async () => {
  process.env.PAYSTACK_SECRET_KEY = "sk_live_payments";
  try {
    const d = await loadSendSetup(cfo);
    assert.equal(d.ready, false);
    assert.match(d.checks.find((c) => c.id === "sending").note, /same kind/);
    assert.equal(d.checks.find((c) => c.id === "question").ok, false, "a test question proves nothing for real money");
    assert.equal((await loadSend(cfo)).ready, false);
  } finally {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_payments";
  }
});

test("money sent on Paystack itself is shown to a person", async () => {
  await event("transfer.success", { reference: "made-elsewhere", amount: 500000, recipient: { name: "X" } });
  const all = (await db().collection("moneyIssues").get()).docs.map((d) => d.data());
  assert.ok(all.some((i) => /outside the system/.test(i.title)));
});

/** What Firebase gives after the password is typed. */
const typed = (uid, over = {}) => {
  const now = Math.floor(Date.now() / 1000),
    b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"),
    iss = "https://securetoken.google.com/test",
    claims = { aud: "test", iss, sub: uid, staff: true, auth_time: now - 5, iat: now - 5, exp: now + 3600, ...over },
    head = `${b64({ alg: "RS256", kid: "k1", typ: "JWT" })}.${b64(claims)}`;
  return `${head}.${crypto.sign("RSA-SHA256", Buffer.from(head), fake.idPrivateKey).toString("base64url")}`;
};

test("the CEO and the CFO send alone, with their password only, and the other director is told", async () => {
  const count = pay.sent.length,
    want = { action: "send", ...details(900000, { accountNumber: "0012345671" }) };
  pay.balance = 200000000;
  const review = await as("abdul", { ...want, action: "review" });
  assert.deepEqual([review.alone, review.needsSecondStep, review.approvers], [true, false, ["salihu"]]);

  const now = Math.floor(Date.now() / 1000);
  assert.equal((await as("abdul", want)).code, "need_password");
  for (const idToken of [
    "x",
    typed("salihu"),
    typed("abdul", { auth_time: now - 600 }),
    typed("abdul", { staff: false }),
  ])
    assert.equal((await as("abdul", { ...want, idToken })).code, "bad_password");
  assert.equal((await as("hauwa", { ...want, idToken: typed("hauwa") })).status, 403, "Finance cannot");
  assert.equal(pay.sent.length, count, "nothing was sent or saved by the tries above");

  const r = await as("abdul", { ...want, idToken: typed("abdul") });
  assert.equal(r.status, "pending", r.error);
  assert.equal(pay.sent.length, count + 1);
  const t = await getTransfer(r.id);
  assert.deepEqual([t.approvals.length, t.approvals[0].uid, t.approvals[0].alone], [1, "abdul", true]);
  const told = (await db().collection("inbox").get()).docs.map((d) => d.data());
  const about = told.filter((x) => x.href === `/admin/money/transfer/${r.id}`);
  assert.deepEqual([about.length, about[0].uid, about[0].title], [1, "salihu", "abdul is sending ₦900,000"]);
  assert.equal((await as("abdul", { ...want, idToken: typed("abdul") })).code, "repeat");
});

test("two sends at the same moment: one payment, also when both say it is different", async () => {
  const count = pay.sent.length,
    want = { action: "send", ...details(925), idToken: typed("abdul"), again: true };
  const same = await Promise.all([as("abdul", want), as("abdul", want)]);
  assert.deepEqual(same.map((r) => r.status).sort(), [409, "pending"]);
  assert.equal(pay.sent.length, count + 1);

  // A code works once, also when two requests bring it together.
  const one = await code("abdul"),
    [x, y] = await Promise.all([1, 2].map(() => mfa.verifyChallenge("abdul", { code: one })));
  assert.deepEqual([x.ok, y.ok].sort(), [false, true]);

  const ask = { action: "prepare", ...details(935) };
  const both = await Promise.all([as("hauwa", ask), as("hauwa", ask)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.equal(both.find((r) => r.status === 409).code, "repeat");
  // Refused or withdrawn: the same payment can be asked for again.
  await as("hauwa", { action: "decline", id: both.find((r) => r.status === 200).id });
  await prepared(935);
});

test("their own waiting transfer needs the password, not a code", async () => {
  const r = await as("salihu", { action: "prepare", ...details(910) });
  assert.equal((await loadTransfer(cfo, r.id)).alone, true);
  assert.equal((await as("salihu", { action: "approve", id: r.id, code: await code("salihu") })).code, "need_password");
  const sent = await as("salihu", {
    action: "approve",
    id: r.id,
    idToken: typed("salihu"),
  });
  assert.equal(sent.status, "pending", sent.error);
  // Someone else's transfer still needs the code; a password does not replace it.
  const id = await prepared(915);
  assert.equal((await as("salihu", { action: "approve", id, idToken: typed("salihu") })).code, "bad_code");
  assert.equal((await loadTransfer(cfo, id)).needsSecondStep, false);
});

test("a phone's fingerprint counts only after the password, for that person, until they sign out everywhere", async () => {
  const trust = async (uid, body) => {
    globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600);
    const r = await phone.POST(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }));
    return { status: r.status, ...(await r.json()) };
  };
  assert.equal((await trust("salihu", { idToken: "x" })).code, "bad_password");
  assert.equal((await trust("hauwa", { idToken: typed("hauwa") })).status, 403);
  const { phoneKey } = await trust("salihu", { idToken: typed("salihu") });
  const stored = (await db().collection("staffPhones").get()).docs.map((d) => JSON.stringify(d.data())).join();
  assert.ok(!stored.includes(phoneKey.split(".")[1]), "only a hash is kept");
  const go = async (uid, amount, key) => as(uid, { action: "send", ...details(amount), phoneKey: key });
  assert.equal((await go("abdul", 920, phoneKey)).code, "bad_phone", "someone else's phone");
  assert.equal((await go("salihu", 920, `${phoneKey.slice(0, -1)}z`)).code, "bad_phone");
  assert.equal((await go("salihu", 920, phoneKey)).status, "pending");
  await db()
    .collection("staff")
    .doc("salihu")
    .update({ sessionsValidFrom: Date.now() - 1000 });
  await db()
    .collection("staffPhones")
    .doc(phoneKey.split(".")[0])
    .update({ createdMs: Date.now() - 5000 });
  assert.equal((await go("salihu", 930, phoneKey)).code, "bad_phone");
  await db().collection("staff").doc("salihu").update({ sessionsValidFrom: 0 });
});

test("a test key's three look-ups a day: said plainly, not used twice, and an account that always works", async () => {
  pay.limit = true;
  const name = (accountNumber, bankCode) => as("hauwa", { action: "name", accountNumber, bankCode });
  assert.match((await name("7030000002", "999992")).error, /only 3 real accounts a day/);
  assert.equal((await name("0012345678", "301")).name, "KADUNA PAPER LTD", "kept from before");
  assert.equal((await name("1000000001", "057")).name, "PAYSTACK TEST ACCOUNT");
  pay.limit = false;
});

test("the bank is suggested from the number; a live key keeps only banks that know it", async () => {
  const ask = async (accountNumber) => (await as("hauwa", { action: "banks", accountNumber })).banks.map((b) => b.name);
  assert.deepEqual((await ask("7030000002")).slice(0, 2), ["OPay", "PalmPay"]);
  process.env.PAYSTACK_TRANSFER_KEY = "sk_live_pretend";
  pay.holders = { 999992: "AISHA BELLO" };
  const { banks } = await as("hauwa", { action: "banks", accountNumber: "7030000002" });
  assert.deepEqual(banks, [{ code: "999992", name: "OPay", holder: "AISHA BELLO" }]);
  process.env.PAYSTACK_TRANSFER_KEY = "sk_test_sending";
  pay.holders = null;
  assert.equal((await as("ada", { action: "banks", accountNumber: "7030000002" })).status, 403);
});

test("the CEO and the CFO refund alone with their password; Finance still needs a second person", async () => {
  await db()
    .collection("orders")
    .doc("RF9")
    .set({ ref: "RF9", division: "prints", customer: { name: "Amina" } });
  await db()
    .collection("payments")
    .doc("ps-RF9")
    .set({ orderId: "RF9", ref: "RF9", method: "paystack", reference: "ZGI-rf-9", amount: 1000, at: Date.now() });
  const refund = async (uid, body) => {
    globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600);
    const r = await desk.POST(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }), {});
    return { status: r.status, ...(await r.json()) };
  };
  const want = { action: "refund.send", paymentId: "ps-RF9", amount: 400, reason: "Test" };
  const rows = async () => (await db().collection("refunds").get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  assert.equal((await loadRefund(ceo, "ps-RF9")).alone, true);
  assert.equal((await loadRefund(finance, "ps-RF9")).alone, false);

  assert.equal((await refund("abdul", want)).code, "need_password");
  assert.equal((await refund("abdul", { ...want, idToken: typed("salihu") })).code, "bad_password");
  assert.equal((await refund("hauwa", { ...want, idToken: typed("hauwa") })).status, 403);
  assert.deepEqual([pay.refunds.length, (await rows()).length], [0, 0], "nothing was sent or saved");

  const r = await refund("abdul", { ...want, idToken: typed("abdul") });
  assert.equal(r.status, 200, r.error);
  assert.deepEqual([pay.refunds.length, pay.refunds[0].amount], [1, 40000]);
  assert.equal((await rows())[0].status, "pending");
  const told = (await db().collection("inbox").get()).docs.map((d) => d.data());
  assert.deepEqual(
    told.filter((x) => /refunding/.test(x.title)).map((x) => [x.uid, x.title]),
    [["salihu", "abdul is refunding ₦400"]]
  );

  // One they asked for earlier, before this was allowed: finished with the password.
  assert.equal((await refund("salihu", { ...want, action: "refund", amount: 300 })).status, 200);
  const waiting = (await rows()).find((x) => x.status === "awaiting_approval");
  const row = (await loadPaystack(cfo)).needs.find((x) => x.id === waiting.id);
  assert.deepEqual(
    row.actions.map((a) => [a.label, !!a.prove]),
    [
      ["Refund now", true],
      ["Withdraw", false],
    ]
  );
  const finish = { action: "refund.approve", id: waiting.id };
  assert.equal((await refund("salihu", finish)).code, "need_password");
  assert.equal(pay.refunds.length, 1);
  assert.equal((await refund("salihu", { ...finish, idToken: typed("salihu") })).status, 200);
  assert.equal(pay.refunds.length, 2);
  assert.equal((await refund("salihu", { ...finish, idToken: typed("salihu") })).status, 403, "only once");

  // Finance asks; they cannot say yes themselves.
  assert.equal((await refund("hauwa", { ...want, action: "refund", amount: 300 })).status, 200);
  const theirs = (await rows()).find((x) => x.status === "awaiting_approval");
  assert.equal((await refund("hauwa", { action: "refund.approve", id: theirs.id })).status, 403);
  assert.equal(pay.refunds.length, 2);
});
