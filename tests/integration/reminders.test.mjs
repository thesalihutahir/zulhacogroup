// The daily reminders: customers and staff are told by notification, once each, and no email goes out.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.LINK_SECRET = "test-link-secret";
process.env.CRON_SECRET = "c".repeat(40);
const { db } = await import("../../lib/firebase-admin.js");
const { noticesFor } = await import("../../lib/customer-notices.js");
const daily = await import("../../app/api/cron/reminders/route.js");
const often = await import("../../app/api/cron/sla/route.js");
const DAY = 86400000,
  now = Date.now();
const run = async (h) => {
  const r = await h.GET(new Request("http://x/", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }));
  assert.equal(r.status, 200);
  return r.json();
};
const count = async (c) => (await db().collection(c).limit(100).get()).docs.length;
const put = (c, id, x) => db().collection(c).doc(id).set(x);

test("a customer is reminded about a proof once, and staff about a deadline, with no email", async () => {
  await put("staff", "abdul", {
    email: "a@x.com",
    name: "A",
    active: true,
    assignments: [{ roleId: "ceo", scope: "group" }],
  });
  await put("orders", "o1", {
    ref: "ZG-1",
    customerEmail: "amina@example.com",
    summary: "500 flyers",
    status: "proof_sent",
    history: [{ at: now - 1.5 * DAY, to: "proof_sent" }],
  });
  await put("notices", "old", { email: "amina@example.com", title: "x", body: "x", createdMs: now - 90 * DAY });
  await put("filings", "f1", {
    title: "Tax return",
    status: "open",
    dueDate: new Date(now + 5 * DAY).toISOString().slice(0, 10),
  });
  assert.equal((await run(daily)).customers, 1);
  assert.equal((await run(daily)).customers, 0);
  const n = await noticesFor("amina@example.com");
  assert.deepEqual(
    n.map((x) => [x.title, x.href]),
    [["Your proof is waiting for you", "/account/jobs/ZG-1/proof"]]
  );
  assert.equal((await noticesFor("someone@else.com")).length, 0);
  assert.equal(await count("inbox"), 1);
  assert.equal(await count("notifications"), 0); // the record of emails sent
});
test("a customer left waiting reaches the person on the job, then the directors, with no email", async () => {
  await put("staff", "fd", {
    email: "f@x.com",
    name: "F",
    active: true,
    assignments: [{ roleId: "sales_support", scope: "division", division: "prints" }],
  });
  await put("requests", "r1", {
    ref: "R1",
    status: "new",
    division: "prints",
    assignedTo: "fd",
    contact: { name: "Musa" },
    createdMs: now - 10 * DAY,
  });
  const before = await count("inbox");
  await run(often);
  const rows = (await db().collection("inbox").limit(100).get()).docs
    .map((d) => d.data())
    .filter((d) => /Late reply/.test(d.title));
  assert.deepEqual(rows.map((d) => d.uid).sort(), ["abdul", "fd"]);
  assert.equal(await count("inbox"), before + 2);
  await run(often);
  assert.equal(await count("inbox"), before + 2);
  assert.equal(await count("notifications"), 0);
});
