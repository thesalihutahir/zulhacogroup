// The front desk: a walk-in sale from customer to receipt, part payments, and the handover with or without a code.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.LINK_SECRET = "test-link-secret";
const { db, snap } = await import("../../lib/firebase-admin.js");
const { signSession } = await import("../../lib/jwt.js");
const { loadBalances } = await import("../../lib/ledger.js");
const L = await import("../../lib/core/ledger.js");
const { markReady } = await import("../../lib/jobs.js");
const { sigFor } = await import("../../lib/verify.js");
const jobs = await import("../../app/api/admin/jobs/route.js");
const orders = await import("../../app/api/admin/orders/[id]/route.js");
const hand = await import("../../app/api/admin/handover/route.js");
const expenses = await import("../../app/api/admin/expenses/route.js");
const { checkCode } = await import("../../lib/verify-page.js");

const person = (uid, roleId, divisions = ["prints"]) =>
  db()
    .collection("staff")
    .doc(uid)
    .set({ email: `${uid}@x.com`, name: uid, active: true, assignments: [{ roleId, divisions }] });
await person("ada", "sales_support");
await person("creative", "creative");
await person("other", "sales_support", ["apparel"]);
await db()
  .collection("priceItems")
  .doc("flyer")
  .set({ name: "A5 flyers", division: "prints", materialPerUnit: 100, active: true });
const as = async (uid) =>
  (globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600));
const call = async (h, body, params) => {
  const r = await h(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve(params || {}),
  });
  return { status: r.status, ...(await r.json()) };
};
const sell = (over = {}) =>
  call(jobs.POST, {
    next: "pay",
    division: "prints",
    contact: { name: "Amina Bello", phone: "0803 000 0142" },
    items: [{ description: "Banner", qty: 2, unitPrice: 45000 }],
    deadline: "2026-12-30",
    ...over,
  });
const order = async (id) => snap(await db().collection("orders").doc(id).get());
const invoices = async (id) =>
  (await db().collection("invoices").where("orderId", "==", id).get()).docs
    .map(snap)
    .sort((a, b) => a.createdMs - b.createdMs);
const pay = (id, b) => call(orders.POST, { action: "payment", ...b }, { id });
const balanced = async () => {
  const t = L.trialBalance(await loadBalances());
  assert.equal(t.debit, t.credit);
};
const bal = async (code) =>
  (await loadBalances()).filter((x) => x.account === code).reduce((s, x) => s + x.debit - x.credit, 0);

test("walk-in sale: one bill, part payment into the books, receipt with code, balance kept", async () => {
  await as("ada");
  const s = await sell();
  assert.equal(s.status, 200, s.error);
  assert.equal(s.owed, 90000);
  let o = await order(s.orderId);
  assert.deepEqual([o.status, o.summary, o.dueDate], ["confirmed", "2 Banner", "2026-12-30"]);
  const [inv, ...more] = await invoices(s.orderId);
  assert.deepEqual([inv.kind, inv.total, more.length], ["full", 90000, 0]);

  const p = await pay(s.orderId, { amount: 45000, method: "transfer", reference: "MFY-7740921" });
  assert.equal(p.status, 200, p.error);
  assert.deepEqual([p.receipt.owed, p.receipt.into, p.receipt.by], [45000, "Moniepoint", "ada"]);
  assert.equal(p.receipt.code.replace(" ", ""), sigFor("o", s.ref));
  assert.match(p.receipt.link, /view=receipt/);
  o = await order(s.orderId);
  assert.deepEqual([o.paid, o.status], [45000, "awaiting_specs"]); // the money starts the work
  assert.equal(await bal("1000"), 4500000);
  await balanced();

  // The same alert again is stopped, and only goes through when staff confirm it covers both
  const again = await pay(s.orderId, { amount: 1000, method: "transfer", reference: "mfy 7740921" });
  assert.deepEqual([again.status, again.code], [409, "reference_used"]);
  const chk = await call(orders.POST, { action: "reference", reference: "MFY7740921" }, { id: s.orderId });
  assert.deepEqual(chk.used, { ref: s.ref, amount: 45000 });
  assert.equal(
    (await pay(s.orderId, { amount: 1000, method: "transfer", reference: "mfy 7740921", sameReference: true })).status,
    200
  );
  // More than is owed is refused, and cash needs no reference
  assert.match(
    (await pay(s.orderId, { amount: 44001, method: "cash" })).error,
    /more than the customer owes \(₦44,000\)/
  );
  const last = await pay(s.orderId, { amount: 44000, method: "cash" });
  assert.equal(last.receipt.owed, 0);
  assert.match((await pay(s.orderId, { amount: 1, method: "cash" })).error, /already paid in full/);
  assert.equal((await invoices(s.orderId))[0].status, "paid");
  await balanced();
});

test("list prices hold at the counter; saving and quoting work without payment", async () => {
  await as("ada");
  const low = await sell({
    items: [{ description: "A5 flyers", qty: 500, unitPrice: 1, priceItemId: "flyer", options: [] }],
  });
  assert.match(low.error, /below the price list/);
  const none = await sell({ items: [{ description: "Odd job", qty: 1, unitPrice: 0 }] });
  assert.match(none.error, /Add a price first/);
  const before = (await db().collection("orders").get()).docs.length;
  const saved = await sell({ next: "request", items: [], notes: "Wants a signboard, size not sure" });
  assert.equal(saved.status, 200, saved.error);
  const q = await sell({ next: "quote" });
  assert.match(q.quoteUrl, /\/quote\/ZG-PR-/);
  const r = snap(await db().collection("requests").doc(q.id).get());
  assert.deepEqual([r.status, r.quoteTotal, r.summary], ["quoted", 90000, "2 Banner"]);
  assert.equal((await db().collection("orders").get()).docs.length, before);
  assert.match((await sell({ contact: { name: "A", phone: "1" } })).error, /name|phone/);
});

test("nobody sells or takes money outside their job", async () => {
  await as("creative");
  assert.equal((await sell()).status, 403);
  await as("ada");
  const s = await sell();
  await as("other");
  assert.equal((await pay(s.orderId, { amount: 5, method: "cash" })).status, 403);
  await as("creative");
  assert.equal((await pay(s.orderId, { amount: 5, method: "cash" })).status, 403);
  // Taking a customer's money never lets the front desk pay money out or move jobs by hand
  await as("ada");
  await db()
    .collection("expenses")
    .doc("x1")
    .set({ status: "approved", division: "prints", amount: 100, category: "Other", description: "x" });
  assert.equal((await call(expenses.POST, { action: "paid", id: "x1", method: "cash" })).status, 403);
  assert.equal((await call(orders.POST, { action: "status", status: "cancelled" }, { id: s.orderId })).status, 403);
});

test("an online deposit: paying more than the deposit replaces it with one bill", async () => {
  const { billAccepted } = await import("../../lib/orders.js");
  const req = {
    id: "rq1",
    ref: "ZG-PR-2026-7001",
    division: "prints",
    divisionLabel: "Prints",
    customerEmail: "c@x.com",
    contact: { name: "Kano Ltd", phone: "08030001111" },
    salt: "s",
  };
  await db()
    .collection("requests")
    .doc("rq1")
    .set({ ...req, status: "accepted" });
  const quote = { items: [{ description: "Signboard", qty: 1, unitPrice: 200000 }], total: 200000 };
  await db().collection("quotes").doc("qq1").set(quote);
  const { order: o, invoice } = await billAccepted({ quote: { id: "qq1", ...quote }, request: req, by: "Website" });
  assert.deepEqual([invoice.kind, invoice.total], ["deposit", 140000]);
  await as("ada");
  // Exactly part of the deposit: the deposit bill takes it. The rest later: the balance is billed at that moment.
  assert.equal((await pay(o.id, { amount: 100000, method: "cash" })).status, 200);
  const p = await pay(o.id, { amount: 100000, method: "cash" });
  assert.equal(p.status, 200, p.error);
  assert.equal(p.receipt.owed, 0);
  assert.deepEqual(
    (await invoices(o.id)).map((i) => [i.kind, i.status, i.paid]),
    [
      ["deposit", "paid", 140000],
      ["balance", "paid", 60000],
    ]
  );
  await balanced();

  await db()
    .collection("requests")
    .doc("rq2")
    .set({ ...req, ref: "ZG-PR-2026-7002", status: "accepted" });
  await db().collection("quotes").doc("qq2").set(quote);
  const b = await billAccepted({
    quote: { id: "qq2", ...quote },
    request: { ...req, id: "rq2", ref: "ZG-PR-2026-7002" },
    by: "Website",
  });
  assert.equal((await pay(b.order.id, { amount: 200000, method: "pos", reference: "RRN 1" })).status, 200);
  assert.deepEqual(
    (await invoices(b.order.id)).map((i) => [i.kind, i.status]),
    [
      ["deposit", "void"],
      ["full", "paid"],
    ]
  );
  await balanced();
});

test("handover: scanned, typed, by receipt, or phone number with a reason; the debt stays", async () => {
  await as("ada");
  const make = async (paid) => {
    const s = await sell();
    if (paid) await pay(s.orderId, { amount: paid, method: "cash" });
    return s;
  };
  const s = await make(45000),
    code = sigFor("o", s.ref);
  // Not ready yet: found, but it cannot be closed
  let f = await call(hand.POST, { code });
  assert.equal(f.job.state, "not_ready");
  assert.match((await call(orders.POST, { action: "close", how: "code", code }, { id: s.orderId })).error, /Ready/);
  await markReady(await order(s.orderId), { name: "p" });
  f = await call(hand.POST, { code: `${code.slice(0, 4)} ${code.slice(4)}`.toLowerCase() });
  assert.deepEqual([f.job.orderId, f.job.owed, f.job.state, f.job.phoneEnd], [s.orderId, 45000, "ready", "0142"]);
  assert.equal((await call(hand.POST, { code: "ABCDEFGH" })).status, 404);
  // A code for another job is refused
  const t = await make(90000);
  await markReady(await order(t.orderId), { name: "p" });
  assert.match(
    (await call(orders.POST, { action: "close", how: "code", code }, { id: t.orderId })).error,
    /does not match/
  );
  const c = await call(orders.POST, { action: "close", how: "code", code: f.job.code }, { id: s.orderId });
  assert.equal(c.owed, 45000);
  let o = await order(s.orderId);
  assert.deepEqual(
    [o.status, o.debt, o.debtAmount, o.closedHow, o.closedBy],
    ["completed", true, 45000, "code", "ada"]
  );

  // The receipt's own code hands over its job, and no other
  const [inv] = await invoices(t.orderId),
    rs = sigFor("r", inv.number);
  const g = await call(hand.POST, { code: `https://zulhacogroup.com/v/r/${inv.number}/${rs}` });
  assert.deepEqual([g.job.orderId, g.job.receipt], [t.orderId, inv.number]);
  const v = await checkCode("r", inv.number, rs, {
    uid: "ada",
    active: true,
    assignments: [{ roleId: "sales_support", divisions: ["prints"] }],
  });
  assert.equal(v.collect.state, "ready");
  assert.equal((await checkCode("r", inv.number, rs, null)).collect, null); // a customer sees no handover box
  assert.equal(
    (await call(orders.POST, { action: "close", how: "scan", code: rs, receipt: inv.number }, { id: t.orderId }))
      .status,
    200
  );

  // No code: the full number and a reason, both kept
  const u = await make(90000);
  await markReady(await order(u.orderId), { name: "p" });
  const close = (b) => call(orders.POST, { action: "close", how: "phone", ...b }, { id: u.orderId });
  assert.match((await close({ phone: "08030000142" })).error, /why/);
  assert.match((await close({ phone: "0142", reason: "Lost the receipt" })).error, /does not match/);
  assert.equal((await close({ phone: "+234 803 000 0142", reason: "Lost the receipt" })).status, 200);
  o = await order(u.orderId);
  assert.deepEqual([o.closedHow, o.closedNote, !!o.debt], ["phone", "Lost the receipt", false]);
  await balanced();
});

test("the app gets the same New job and Hand over data as the website, without our costs", async () => {
  const newJob = await import("../../app/api/app/jobs/new/route.js"),
    handover = await import("../../app/api/app/handover/route.js"),
    page = await import("../../app/api/app/requests/[id]/route.js");
  const get = async (h, params) => {
    const r = await h(new Request("http://x/api"), { params: Promise.resolve(params || {}) });
    return { status: r.status, ...(await r.json()) };
  };
  await as("ada");
  const n = await get(newJob.GET);
  assert.deepEqual([n.status, n.canPrice, n.canPay], [200, true, true]);
  assert.equal(n.priceList[0].name, "A5 flyers");
  assert.equal(n.priceList[0].materialPerUnit, undefined);
  assert.equal((await get(handover.GET)).canPay, true);
  const s = await sell(),
    j = (await get(page.GET, { id: s.id })).job;
  assert.deepEqual([j.what, j.dueLabel, j.owed, j.can.pay, j.quoteOut], ["2 Banner", "Wed 30 Dec", 90000, true, null]);
  assert.ok(j.startAmount > 0);
  const q = await sell({ next: "quote" }),
    k = (await get(page.GET, { id: q.id })).job;
  assert.match(k.quoteOut.message, /₦90,000\. See it here: http/);
  await as("creative");
  assert.equal((await get(newJob.GET)).status, 403);
});

test("a new customer is added once, and only by people who may start a job", async () => {
  const customers = await import("../../app/api/admin/customers/route.js");
  await as("ada");
  const a = await call(customers.POST, { name: "Zainab Lawal", phone: "0806 777 0199" });
  assert.equal(a.status, 200);
  const twin = await call(customers.POST, { name: "Z. Lawal", phone: "+234 806 777 0199" });
  assert.equal(twin.status, 409);
  assert.equal(twin.id, a.id);
  await as("creative");
  assert.equal((await call(customers.POST, { name: "Someone Else", phone: "08067770100" })).status, 403);
});

test("the app's Home, customers and money show what the website shows, to the same people", async () => {
  const home = await import("../../app/api/app/home/route.js"),
    list = await import("../../app/api/app/customers/route.js"),
    one = await import("../../app/api/app/customers/[id]/route.js"),
    money = await import("../../app/api/app/money/route.js"),
    newJob = await import("../../app/api/app/jobs/new/route.js"),
    page = await import("../../app/api/app/requests/[id]/route.js");
  const get = async (h, url = "http://x/api", params) => {
    const r = await h(new Request(url), { params: Promise.resolve(params || {}) });
    return { status: r.status, ...(await r.json()) };
  };
  await as("ada");
  const h = await get(home.GET, "http://x/api?v=2");
  assert.match(h.hello, /, ada$/);
  assert.equal(h.totals ?? null, null); // the front desk does not see the bank balances
  assert.equal(h.canCreate, true);
  const l = await get(list.GET, "http://x/api?v=2"),
    amina = l.rows.find((r) => r.name === "Amina Bello");
  assert.ok(amina.jobs > 0);
  const c = await get(one.GET, undefined, { id: amina.id });
  assert.equal(c.customer.name, "Amina Bello");
  assert.equal((await get(one.GET, undefined, { id: "nobody" })).status, 404);
  assert.equal((await get(newJob.GET, `http://x/api?customer=${amina.id}`)).customer.name, "Amina Bello");
  const s = await sell();
  assert.equal((await get(page.GET, undefined, { id: s.id })).job.proof.count, 0);

  await person("cfo", "cfo", ["group"]);
  await as("cfo");
  const m = await get(money.GET);
  assert.equal(m.status, 200);
  assert.ok(m.pages.length > 3 && m.totals.places.length > 0);
  assert.equal(
    m.totals.places.reduce((n, p) => n + p.amount, 0),
    m.totals.total
  );
  await as("creative");
  assert.equal((await get(money.GET)).status, 403);
});

test("the front desk counts the cash box; Finance looks at a difference, and the books do not move", async () => {
  const cash = await import("../../app/api/admin/cash-count/route.js");
  const { loadCashBox } = await import("../../lib/cash.js");
  const { loadNeeds } = await import("../../lib/needs.js");
  const { getStaff } = await import("../../lib/session.js");
  await person("fin", "accountant", []);
  await as("ada");
  const box = (await loadCashBox({ ...(await getStaff()) })).books;
  assert.equal((await call(cash.POST, { counted: box - 500 })).status, 400); // a difference needs a reason
  const r = await call(cash.POST, { counted: box - 500, reason: "Gave change" });
  assert.equal(r.diff, -500);
  assert.equal((await call(cash.POST, { counted: box })).diff, 0);
  assert.equal((await loadCashBox(await getStaff())).books, box);
  assert.equal((await call(cash.POST, { action: "sorted", id: r.id, answer: "Change given" })).status, 403);
  await as("creative");
  assert.equal((await call(cash.POST, { counted: 1 })).status, 403);
  await as("fin");
  const fin = { ...(await getStaff()) };
  assert.ok((await loadNeeds(fin)).some((n) => n.kind === "cash" && /500 short/.test(n.title)));
  assert.equal((await call(cash.POST, { action: "sorted", id: r.id, answer: "Change given" })).status, 200);
  assert.equal((await call(cash.POST, { action: "sorted", id: r.id, answer: "Again" })).status, 400);
  assert.ok(!(await loadNeeds(fin)).some((n) => n.kind === "cash"));
});

test("one person's switches: saved only when they differ, and never beyond the giver", async () => {
  const users = await import("../../app/api/admin/users/route.js");
  const real = globalThis.fetch;
  globalThis.fetch = (url, o) =>
    String(url).includes("identitytoolkit")
      ? Promise.resolve(new Response(JSON.stringify({ users: [{ localId: "coo", email: "coo@x.com" }] })))
      : real(url, o);
  await person("coo", "coo", []);
  await person("boss", "ceo", []);
  await as("boss");
  const body = (o) => ({
    email: "coo@x.com",
    name: "coo",
    assignments: [{ roleId: "coo", divisions: [] }],
    switches: { jobs: true, prices: true },
    ...o,
  });
  const r = await call(users.POST, body());
  if (r.status !== 200) assert.fail(JSON.stringify(r));
  const saved = async () => (await db().collection("staff").doc("coo").get()).data();
  assert.deepEqual((await saved()).switches, { prices: true });
  assert.equal((await call(users.POST, body({ switches: { prices: false } }))).status, 200);
  assert.deepEqual((await saved()).switches, {});
  await as("coo");
  assert.equal((await call(users.POST, body({ switches: { approve: true } }))).status, 403); // not their own access
});
