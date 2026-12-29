// A director says no to a price cut, the CEO reads the money records without changing them, and email stays off the bell.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
const { db, snap } = await import("../../lib/firebase-admin.js");
const { signSession } = await import("../../lib/jwt.js");
const quotes = await import("../../app/api/admin/quotes/route.js");
const waiting = await import("../../app/api/app/approvals/route.js");
const records = await import("../../app/api/app/finance/records/route.js");
const change = await import("../../app/api/admin/records/route.js");
const { notifyUser } = await import("../../lib/notify.js");

const people = { boss: ["ceo", true], fin: ["cfo", true], ada: ["sales_support", false], pro: ["operations", false] };
for (const [uid, [roleId, director]] of Object.entries(people))
  await db()
    .collection("staff")
    .doc(uid)
    .set({
      email: `${uid}@x.com`,
      name: uid,
      active: true,
      director,
      assignments: [{ roleId, divisions: ["prints"] }],
    });
const as = async (uid) =>
  (globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600));
const call = async (h, body) => {
  const r = await h(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) };
};
const see = async (h, url = "http://x/api") => {
  const r = await h(new Request(url));
  return { status: r.status, ...(await r.json()) };
};
const quote = async (id) => snap(await db().collection("quotes").doc(id).get());
const told = async (uid) =>
  (await db().collection("inbox").where("uid", "==", uid).get()).docs.map((d) => d.data().title);

await db()
  .collection("quotes")
  .doc("q1")
  .set({
    requestId: "r1",
    ref: "ZG-1",
    division: "prints",
    version: 1,
    status: "pending_approval",
    overrideNeed: "director",
    total: 9000,
    createdBy: "ada",
    createdByName: "ada",
    approvals: [],
    items: [
      { description: "Banner", qty: 2, unitPrice: 4000, listUnitPrice: 5000, override: "director" },
      { description: "Eyelets", qty: 1, unitPrice: 1000 },
    ],
  });

test("the Price cuts page shows the list price beside the price asked for", async () => {
  await as("boss");
  const [q] = (await see(waiting.GET)).items;
  assert.match(q.items[0].list, /10,000/);
  assert.equal(q.items[1].list, "");
  assert.match(q.less, /2,000.*less than the list price/);
});
test("a director says no: the reason is needed, and the quote goes back to whoever wrote it", async () => {
  await as("ada");
  assert.equal((await call(quotes.POST, { action: "decline_price", quoteId: "q1", reason: "x" })).status, 403);
  await as("boss");
  assert.equal((await call(quotes.POST, { action: "decline_price", quoteId: "q1", reason: " " })).status, 400);
  assert.equal((await quote("q1")).status, "pending_approval");
  assert.equal((await call(quotes.POST, { action: "decline_price", quoteId: "q1", reason: "Too low" })).status, 200);
  const q = await quote("q1");
  assert.deepEqual([q.status, q.declined.by, q.declined.reason], ["draft", "boss", "Too low"]);
  assert.ok((await told("ada")).includes("Price not approved: ZG-1"));
  assert.deepEqual((await see(waiting.GET)).items, []);
  assert.equal((await call(quotes.POST, { action: "decline_price", quoteId: "q1", reason: "Again" })).status, 400);
});
test("the CEO reads bills, loans and assets but cannot change them", async () => {
  await as("boss");
  const d = await see(records.GET, "http://x/api?tab=bills");
  assert.equal(d.status, 200);
  assert.deepEqual([d.tab, d.canEdit, d.tabs.length], ["bills", false, 6]);
  const no = await call(change.POST, {
    action: "cash.move",
    move: { from: "transfer", to: "petty", amount: 10, date: "2026-12-29", note: "" },
  });
  assert.equal(no.status, 403);
  await as("fin");
  assert.equal((await see(records.GET, "http://x/api?tab=bills")).canEdit, true);
  await as("pro");
  assert.equal((await see(records.GET, "http://x/api?tab=bills")).status, 403);
});
test("an email that came in is not put on the bell; everything else is", async () => {
  await notifyUser("pro", { title: "Email from a customer", type: "email" });
  await notifyUser("pro", { title: "New job", type: "request" });
  assert.deepEqual(await told("pro"), ["New job"]);
});
