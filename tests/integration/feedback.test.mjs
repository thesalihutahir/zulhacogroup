// A customer's feedback after a job: who hears about it, who reads it and who may put it on the website.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.LINK_SECRET = "test-link-secret";
const { db } = await import("../../lib/firebase-admin.js");
const { signSession } = await import("../../lib/jwt.js");
const send = await import("../../app/api/public/feedback/route.js");
const list = await import("../../app/api/app/customers/feedback/route.js");
const review = await import("../../app/api/admin/marketing/testimonials/route.js");
const { getTestimonials } = await import("../../lib/content.js");

const put = (col, id, d) => db().collection(col).doc(id).set(d);
const as = async (uid, staff = true) =>
  (globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff, ...(staff && { mfa: "ok" }) }, 3600));
const post = async (h, body) => {
  globalThis.__testHeaders = { "cf-connecting-ip": "10.0.0.1" };
  const r = await h(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) };
};
const read = async (uid) => {
  await as(uid);
  const r = await list.GET(new Request("http://x/api"));
  return { status: r.status, ...(await r.json()) };
};
const person = (uid, roleId, divisions = ["*"]) =>
  put("staff", uid, { email: `${uid}@x.com`, name: uid, active: true, assignments: [{ roleId, divisions }] });

test("feedback reaches the people who see customers, and only the CMO puts it on the website", async () => {
  await person("cmo", "cmo");
  await person("coo", "coo");
  await person("desk2", "sales_support", ["apparel"]);
  await put("requests", "r1", {
    ref: "ZG-PR-2026-0001",
    division: "prints",
    customerEmail: "amina@x.com",
    customerEmailVerified: true,
    contact: { name: "Amina Bello", email: "amina@x.com" },
  });
  await put("orders", "o1", { requestId: "r1", ref: "ZG-PR-2026-0001", division: "prints", status: "completed" });
  await put("customers", "amina@x.com", { email: "amina@x.com", name: "Amina Bello" });
  await as("amina", false);
  const said = { ref: "ZG-PR-2026-0001", rating: 4, text: "Quick and neat work.", showName: false };
  assert.equal((await post(send.POST, said)).status, 200);
  assert.equal((await post(send.POST, said)).status, 400); // once for each job

  const told = (await db().collection("inbox").get()).docs.map((d) => d.data());
  assert.deepEqual(told.map((n) => n.uid).sort(), ["cmo", "coo"]);
  assert.equal(told[0].href, "/admin/customers/feedback");

  const coo = await read("coo");
  assert.deepEqual([coo.items.length, coo.canEdit, coo.items[0].statusLabel], [1, false, "Waiting"]);
  assert.match(coo.items[0].about, /^Asked us not to show their name, Zulhaco Prints/);
  assert.equal((await read("desk2")).items?.length || 0, 0); // another division's customer
  await as("coo");
  assert.equal((await post(review.POST, { id: "r1", action: "approve" })).status, 403);
  assert.equal((await getTestimonials()).length, 0);

  assert.equal((await read("cmo")).canEdit, true);
  assert.equal((await post(review.POST, { id: "r1", action: "approve" })).status, 200);
  assert.equal((await read("cmo")).items[0].statusLabel, "On the website");
});
