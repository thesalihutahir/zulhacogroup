// Reminders and progress are notifications. Only the company's legal dates are emailed, and people without an account.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle, signIns } from "./fake-firestore.mjs";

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
const emails = async () =>
  (await db().collection("notifications").limit(100).get()).docs
    .map((d) => d.data())
    .sort((a, b) => (a.at?.toMillis?.() || 0) - (b.at?.toMillis?.() || 0));
const put = (c, id, x) => db().collection(c).doc(id).set(x);

test("a customer is reminded about a proof once, and the company's deadline is the only email", async () => {
  await put("settings", "main", { notifyEmails: ["office@x.com"] });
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
    // the day in Lagos, one hour ahead of UTC
    dueDate: new Date(now + 5 * DAY + 3600000).toISOString().slice(0, 10),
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
  const mails = await emails();
  assert.equal(mails.length, 1);
  assert.equal(mails[0].subject, "Tax return: due in 5 day(s)");
  assert.deepEqual(mails[0].to.sort(), ["a@x.com", "office@x.com"]);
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
  const before = await count("inbox"),
    mails = (await emails()).length;
  await run(often);
  const rows = (await db().collection("inbox").limit(100).get()).docs
    .map((d) => d.data())
    .filter((d) => /Late reply/.test(d.title));
  assert.deepEqual(rows.map((d) => d.uid).sort(), ["abdul", "fd"]);
  assert.equal(await count("inbox"), before + 2);
  await run(often);
  assert.equal(await count("inbox"), before + 2);
  assert.equal((await emails()).length, mails);
});
test("progress is never emailed; a proof and a message are, only to someone who cannot sign in", async () => {
  const { moveOrder } = await import("../../lib/jobs.js");
  const { sendChat } = await import("../../lib/chat.js");
  signIns.set("amina@example.com", true);
  signIns.set("unconfirmed@example.com", false); // signed up, but cannot sign in yet
  for (const [id, email] of [
    ["ra", "amina@example.com"],
    ["rb", "walkin@example.com"],
    ["rc", "unconfirmed@example.com"],
  ]) {
    await put("requests", id, { ref: id, customerEmail: email, contact: { name: "X" }, division: "prints" });
    await put("orders", id, { ref: id, requestId: id, customerEmail: email, status: "confirmed", history: [] });
  }
  const start = (await emails()).length;
  for (const id of ["ra", "rb", "rc"]) {
    const order = {
      id,
      ref: id,
      requestId: id,
      customerEmail: { ra: "amina@example.com", rb: "walkin@example.com", rc: "unconfirmed@example.com" }[id],
    };
    for (const to of ["awaiting_specs", "proof_sent", "in_production", "completed"])
      await moveOrder({ ...order, status: "confirmed" }, to, { by: "A" });
    await sendChat(
      { side: "staff", name: "A", staff: { uid: "abdul", email: "a@x.com" }, request: { id, ...order } },
      { body: "Hello" }
    );
    await new Promise((r) => setTimeout(r, 300)); // the follow-up runs after the answer
  }
  const mails = (await emails()).slice(start);
  assert.deepEqual(mails.map((m) => [m.to[0], m.event]).sort(), [
    ["unconfirmed@example.com", "order.status"],
    ["unconfirmed@example.com", "request.message"],
    ["walkin@example.com", "order.status"],
    ["walkin@example.com", "request.message"],
  ]);
  const bell = await noticesFor("amina@example.com");
  assert.equal(bell.filter((n) => n.title === "New message from Zulhaco").length, 1);
});
