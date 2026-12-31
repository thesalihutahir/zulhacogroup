// The request form without an account, and a customer paying the rest of a job before it is ready.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.LINK_SECRET = "test-link-secret";
const { db, snap } = await import("../../lib/firebase-admin.js");
const { signSession } = await import("../../lib/jwt.js");
const { passFor, passOk } = await import("../../lib/upload-pass.js");
const send = await import("../../app/api/requests/route.js");
const guide = await import("../../app/api/requests/price/route.js");
const act = await import("../../app/api/public/action/route.js");
const switches = await import("../../app/api/admin/settings/divisions/route.js");

const customer = async (email) =>
  (globalThis.__cookie = email ? await signSession({ uid: "c", email, staff: false }, 3600) : undefined);
let visitor = 0; // every call comes from another address, so the limits on one address stay out of the way
const call = async (h, body) => {
  const headers = { "x-forwarded-for": `10.0.0.${++visitor}`, "cf-connecting-ip": `10.0.0.${visitor}` };
  globalThis.__testHeaders = headers;
  const r = await h(new Request("http://x/api", { method: "POST", headers, body: JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) };
};
const form = (x = {}) => ({
  division: "prints",
  summary: "200 wedding cards",
  answers: { product: "Wedding card", quantity: "200" },
  contact: { name: "Fatima Yusuf", phone: "0809 000 0177", email: "Fatima@Example.com" },
  consent: true,
  ...x,
});
const one = async (col, f, v) => snap((await db().collection(col).where(f, "==", v).limit(1).get()).docs[0]);

test("a visitor can send a request with an email address, and it waits for them to prove it", async () => {
  await customer(null);
  const r = await call(send.POST, form());
  assert.equal(r.status, 200, r.error);
  assert.deepEqual([r.email, r.signedIn], ["fatima@example.com", false]);
  const q = await one("requests", "ref", r.ref);
  assert.deepEqual(
    [q.summary, q.customerEmail, q.customerEmailVerified, q.customerUid],
    ["200 wedding cards", "fatima@example.com", false, null]
  );
  // Nothing about the job opens for someone who only knows the reference.
  assert.equal((await call(act.POST, { ref: r.ref, action: "message", message: "Hello" })).status >= 400, true);
  await customer("eve@example.com");
  assert.equal((await call(act.POST, { ref: r.ref, action: "message", message: "Hello" })).status >= 400, true);
  await customer("fatima@example.com");
  assert.equal((await call(act.POST, { ref: r.ref, action: "message", message: "Hello" })).status, 200);
});
test("a visitor can never change a customer record that is already there", async () => {
  await db()
    .collection("customers")
    .doc("amina@example.com")
    .set({ email: "amina@example.com", name: "Amina Bello", phone: "0803" });
  await customer(null);
  const r = await call(
    send.POST,
    form({ contact: { name: "Somebody Else", phone: "0800 000 0000", email: "amina@example.com" } })
  );
  assert.equal(r.status, 200, r.error);
  const c = (await db().collection("customers").doc("amina@example.com").get()).data();
  assert.deepEqual([c.name, c.phone], ["Amina Bello", "0803"]);
});
test("refused: no email, a division that is off, and a file this form did not upload", async () => {
  await customer(null);
  assert.equal((await call(send.POST, form({ contact: { name: "No Mail", phone: "0809 000 0177" } }))).status, 400);
  assert.equal((await call(send.POST, form({ division: "apparel" }))).status, 409);
  const path = "quarantine/form/1-abc-card.pdf";
  assert.ok(passOk(path, passFor(path)) && !passOk(path.replace("card", "other"), passFor(path)));
  const f = await call(send.POST, form({ files: [{ path, name: "card.pdf", pass: "made.up" }] }));
  assert.equal(f.status, 400);
});
test("divisions are switched by someone who runs Settings, and the form follows", async () => {
  const set = (uid, roleId) =>
    db()
      .collection("staff")
      .doc(uid)
      .set({ email: `${uid}@x.com`, name: uid, active: true, assignments: [{ roleId, divisions: ["*"] }] });
  await set("ceo", "ceo");
  await set("desk", "sales_support");
  const as = async (uid) =>
    (globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600));
  await as("desk");
  assert.equal((await call(switches.POST, { division: "apparel", on: true })).status, 403);
  await as("ceo");
  assert.equal((await call(switches.POST, { division: "apparel", on: true })).status, 200);
  await customer(null);
  assert.equal((await call(send.POST, form({ division: "apparel", summary: "20 caps" }))).status, 200);
});
test("the guide price gives a total and nothing about how it is made", async () => {
  await db()
    .collection("priceItems")
    .doc("wed")
    .set({ name: "Wedding card", division: "prints", materialPerUnit: 200, minQty: 50, active: true });
  const p = await call(guide.POST, { item: "wed", qty: 200 });
  assert.ok(p.total > 40000);
  assert.deepEqual(Object.keys(p).sort(), ["status", "total", "urgent"]);
  assert.equal((await call(guide.POST, { item: "wed", qty: 10 })).total, null); // under the smallest order
  assert.equal((await call(guide.POST, { item: "nothing", qty: 10 })).total, null);
});
test("extras picked on the form count in the guide price and reach the job, checked against the price list", async () => {
  await customer(null);
  await db()
    .collection("priceItems")
    .doc("flex")
    .set({
      name: "Flex banner",
      division: "prints",
      sold: "size",
      cost: 200,
      prices: [{ from: 1, each: 300 }],
      options: [
        { label: "Eyelets", price: 1000 },
        { label: "Stand", price: 5000 },
      ],
      online: true,
    });
  const size = { w: 6, h: 4 },
    ask = { item: "flex", qty: 2, size };
  assert.equal((await call(guide.POST, ask)).total, 14400);
  assert.equal((await call(guide.POST, { ...ask, extras: ["Eyelets"] })).total, 16400);
  assert.equal((await call(guide.POST, { ...ask, extras: ["Made up"] })).total, 14400);
  const r = await call(
    send.POST,
    form({
      priceItemId: "flex",
      extras: ["Stand", "Made up"],
      size,
      answers: { product: "Flex banner", quantity: "2" },
    })
  );
  assert.equal(r.status, 200, r.error);
  const q = await one("requests", "ref", r.ref);
  assert.deepEqual([q.priceItemId, q.extras, q.size, q.answers.extras], ["flex", ["Stand"], size, "Stand"]);
  // Staff open the job: the first price starts from exactly that.
  const { loadJobPage } = await import("../../lib/job-page.js");
  const { getStaff } = await import("../../lib/session.js");
  globalThis.__cookie = await signSession({ uid: "desk", email: "desk@x.com", staff: true, mfa: "ok" }, 3600);
  const page = await loadJobPage(await getStaff(), q.id);
  assert.deepEqual([page.asked.priceItemId, page.asked.options, page.asked.unitPrice], ["flex", [1], 12200]);
  // An item of another division, or none at all, is never priced.
  const odd = await call(send.POST, form({ priceItemId: "a/b", extras: ["Stand"] }));
  assert.deepEqual((await one("requests", "ref", odd.ref)).extras, []);
});
test("paying the rest early: one balance bill, made once, for its owner only", async () => {
  await customer(null);
  const r = await call(
    send.POST,
    form({ contact: { name: "Bola Ade", phone: "0809 000 0100", email: "bola@example.com" } })
  );
  const q = await one("requests", "ref", r.ref);
  await db().collection("orders").doc("o1").set({
    ref: r.ref,
    requestId: q.id,
    division: "prints",
    divisionLabel: "Zulhaco Prints",
    customerEmail: "bola@example.com",
    contact: q.contact,
    status: "in_production",
    total: 90000,
    paid: 45000,
    summary: "200 wedding cards",
    history: [],
  });
  await db().collection("invoices").doc("dep").set({
    number: "INV-DEP",
    orderId: "o1",
    requestId: q.id,
    ref: r.ref,
    kind: "deposit",
    net: 45000,
    status: "paid",
    total: 45000,
    paid: 45000,
    createdMs: 1,
  });
  await customer("eve@example.com");
  assert.ok((await call(act.POST, { ref: r.ref, action: "pay_balance" })).status >= 400);
  await customer("bola@example.com");
  const [a, b] = [
    await call(act.POST, { ref: r.ref, action: "pay_balance" }),
    await call(act.POST, { ref: r.ref, action: "pay_balance" }),
  ];
  assert.equal(a.status, 200, a.error);
  assert.equal(a.payUrl, b.payUrl);
  const bills = (await db().collection("invoices").where("orderId", "==", "o1").get()).docs
    .map(snap)
    .filter((i) => i.id !== "dep");
  assert.deepEqual(
    bills.map((i) => [i.kind, i.total, i.status]),
    [["balance", 45000, "issued"]]
  );
});
