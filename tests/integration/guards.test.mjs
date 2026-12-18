import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
const { db } = await import("../../lib/firebase-admin.js");
const { signSession, verifySession } = await import("../../lib/jwt.js");
const A = await import("../../lib/api.js");
const { COOKIE } = await import("../../lib/session.js");

const status = (r) => r.error.status;
const signIn = async (uid, extra = {}) => { globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok", ...extra }, 3600); };
await db().collection("staff").doc("sales").set({ email: "sales@x.com", name: "Sales", active: true, assignments: [{ roleId: "sales_support", divisions: ["prints"] }] });
await db().collection("staff").doc("gone").set({ email: "g@x.com", name: "Gone", active: false, assignments: [{ roleId: "sales_support", divisions: ["prints"] }] });

test("signed sessions: tampering, expiry and the wrong secret are all refused", async () => {
  const t = await signSession({ uid: "u", staff: true }, 3600);
  assert.equal((await verifySession(t)).uid, "u"); assert.ok((await verifySession(t)).iat > 0);
  const [h, b, s] = t.split("."); const evil = Buffer.from(JSON.stringify({ uid: "admin", staff: true, exp: 9999999999 })).toString("base64url");
  assert.equal(await verifySession(`${h}.${evil}.${s}`), null);
  assert.equal(await verifySession(await signSession({ uid: "u" }, -10)), null);
  assert.equal(await verifySession("garbage"), null);
  process.env.SESSION_SECRET = "another-secret"; assert.equal(await verifySession(t), null); process.env.SESSION_SECRET = "test-secret";
});

test("API guard: sign-in, permission and division are all enforced", async () => {
  globalThis.__cookie = undefined; assert.equal(status(await A.staffGuard("requests:view")), 401);
  await signIn("sales");
  const ok = await A.staffGuard("requests:view", "prints"); assert.ok(ok.staff && !ok.error); assert.equal(ok.staff.uid, "sales");
  assert.equal(status(await A.staffGuard("requests:view", "apparel")), 403);        // a Prints person cannot act on Apparel
  assert.equal(status(await A.staffGuard("finance:journals_post")), 403);            // nor reach finance
  assert.equal(status(await A.staffGuard("payroll:approve")), 403);
  await signIn("gone"); assert.equal(status(await A.staffGuard(null)), 401);          // deactivated people are out at once
  await signIn("nobody"); assert.equal(status(await A.staffGuard(null)), 401);        // a valid token for someone who is not staff
});

test("half-finished two-factor sign-ins and enrolment gates", async () => {
  await signIn("sales", { mfa: "pending" }); assert.equal(status(await A.staffGuard(null)), 401);              // password done, code not yet
  await signIn("sales", { mfa: "enroll" }); assert.equal(status(await A.staffGuard("requests:view", "prints")), 403);
  const gate = await A.staffGuard(null, null, { allowEnroll: true }); assert.ok(gate.staff?.mustEnroll);          // only the setup screen is reachable
});

test("sign out everywhere ends older sessions at once", async () => {
  await signIn("sales"); assert.ok((await A.staffGuard("requests:view", "prints")).staff);
  await db().collection("staff").doc("sales").set({ sessionsValidFrom: Date.now() + 5000 }, { merge: true });
  assert.equal(status(await A.staffGuard("requests:view", "prints")), 401);
  await db().collection("staff").doc("sales").set({ sessionsValidFrom: 0 }, { merge: true });
});

test("posts from another site are blocked", async () => {
  await signIn("sales");
  globalThis.__testHeaders = { origin: "https://evil.example", host: "zulhaco.test" }; assert.equal(status(await A.staffGuard("requests:view", "prints")), 403);
  globalThis.__testHeaders = { origin: "https://zulhaco.test", host: "zulhaco.test" }; assert.ok((await A.staffGuard("requests:view", "prints")).staff);
  globalThis.__testHeaders = {}; assert.ok((await A.staffGuard("requests:view", "prints")).staff);                  // no Origin header (same-origin GET)
  assert.equal(await A.sameOrigin(), true);
  globalThis.__testHeaders = { origin: "https://evil.example", host: "zulhaco.test" }; assert.equal(await A.sameOrigin(), false); globalThis.__testHeaders = {};
});

test("customer tracking links are signed per request", async () => {
  const r1 = { ref: "ZG-PR-2026-0001", customerEmail: "a@x.com", salt: "s1" }, r2 = { ...r1, salt: "s2" };
  const k = A.trackKeyFor(r1);
  assert.equal(await A.customerAuth(null, r1, k), true);
  assert.equal(await A.customerAuth(null, r2, k), false);                                                          // a link from another request is useless
  assert.equal(await A.customerAuth(null, r1, k.slice(0, -1) + (k.endsWith("a") ? "b" : "a")), false);
  assert.equal(await A.customerAuth(null, r1, ""), false); assert.equal(await A.customerAuth(null, r1, "short"), false);
});

test("unsubscribe links work only for their own address", () => {
  const t = A.unsubToken("A@x.com"); assert.equal(A.unsubToken("a@x.com"), t);
  assert.equal(A.validUnsub("a@x.com", t), true); assert.equal(A.validUnsub("b@x.com", t), false); assert.equal(A.validUnsub("a@x.com", "x"), false);
});

test("request bodies over 1 MB are refused; rate limits bite", async () => {
  assert.deepEqual(await A.readJson(new Request("http://x", { method: "POST", body: '{"a":1}' })), { a: 1 });
  assert.equal(await A.readJson(new Request("http://x", { method: "POST", body: JSON.stringify({ a: "x".repeat(1_100_000) }) })), null);
  assert.equal(await A.readJson(new Request("http://x", { method: "POST", body: "{broken" })), null);
  const req = { headers: new Headers({ "x-forwarded-for": "9.9.9.9" }) };
  for (let i = 0; i < 3; i++) assert.equal(await A.limited(req, "t", 3, 60000), false);
  assert.equal(await A.limited(req, "t", 3, 60000), true);
  assert.equal(await A.limited({ headers: new Headers({ "x-forwarded-for": "8.8.8.8" }) }, "t", 3, 60000), false);        // other visitors unaffected
});
