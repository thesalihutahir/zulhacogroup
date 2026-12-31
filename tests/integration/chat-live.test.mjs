import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
const { db } = await import("../../lib/firebase-admin.js");
const S = await import("../../lib/session.js");
const { signSession, verifySession } = await import("../../lib/jwt.js");
const { signNote, readNote } = await import("../../lib/core/ticket.js");
const { changesFrom } = await import("../../lib/core/live-changes.js");
const { chatPreview, isPictureName, pictureType } = await import("../../lib/core/chat.js");
const chat = await import("../../lib/chat.js");

await db()
  .collection("staff")
  .doc("sales")
  .set({
    email: "s@x.com",
    name: "Sales",
    active: true,
    assignments: [{ roleId: "sales_support", divisions: ["prints"] }],
  });
for (const [id, email] of [
  ["aisha@x.com", "aisha@x.com"],
  ["musa@x.com", "musa@x.com"],
])
  await db().collection("customers").doc(id).set({ email });
await db()
  .collection("requests")
  .doc("job1")
  .set({
    ref: "ZG-PR-2026-0001",
    division: "prints",
    salt: "salt",
    customerEmail: "aisha@x.com",
    contact: { name: "Aisha", email: "aisha@x.com" },
  });

const CUSTOMER = { uid: "c1", email: "aisha@x.com" },
  STAFF = { uid: "sales", email: "s@x.com", staff: true, mfa: "ok" };
/** Runs fn as one browser with these cookies. */
async function browser(cookies, fn) {
  globalThis.__cookies = cookies;
  try {
    return await fn(cookies);
  } finally {
    delete globalThis.__cookies;
  }
}
const both = async () => ({
  zg_client: await signSession(CUSTOMER, 3600),
  zg_admin: await signSession(STAFF, 3600),
});

test("one browser can be signed in to both sides, and signing out of one keeps the other", async () => {
  await browser(await both(), async (jar) => {
    assert.equal((await S.getCustomer()).email, "aisha@x.com");
    assert.equal((await S.getStaff()).uid, "sales");
    await S.setSessionCookie(STAFF); // staff sign in again
    assert.equal((await S.getCustomer()).email, "aisha@x.com");
    await S.clearSessionCookie("staff");
    assert.equal(await S.getStaff(), null);
    assert.equal((await S.getCustomer()).email, "aisha@x.com");
    assert.ok(jar.zg_client);
  });
});

test("on the public pages nobody is staff, also after the customer signs out; the admin and the app still are", async () => {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://zulhacogroup.com";
  try {
    await browser(await both(), async (jar) => {
      for (const host of ["zulhacogroup.com", "prints.zulhacogroup.com"]) {
        globalThis.__testHeaders = { host };
        assert.equal((await S.getSession()).email, "aisha@x.com");
        assert.equal(await S.getStaff(), null);
      }
      await S.clearSessionCookie("customer");
      for (const host of ["zulhacogroup.com", "prints.zulhacogroup.com"]) {
        globalThis.__testHeaders = { host };
        assert.equal(await S.getSession(), null);
        assert.equal(await S.getStaffSession(), null);
      }
      globalThis.__testHeaders = { host: "admin.zulhacogroup.com" };
      assert.equal((await S.getStaff()).uid, "sales");
      globalThis.__testHeaders = { host: "zulhacogroup.com", authorization: `Bearer ${jar.zg_admin}` };
      assert.equal((await S.getStaff()).uid, "sales");
    });
  } finally {
    delete globalThis.__testHeaders;
    process.env.NEXT_PUBLIC_SITE_URL = site;
    if (site === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  }
});

test("a customer cookie never counts as staff, and the cookies from before the address change are not accepted", async () => {
  await browser({ zg_admin: await signSession(CUSTOMER, 3600) }, async () => assert.equal(await S.getStaff(), null));
  const old = await signSession(CUSTOMER, 3600);
  await browser({ zg_session: old, zg_customer: old }, async () => assert.equal(await S.getCustomer(), null));
});

test("using the site renews an older sign-in, up to a limit counted from the password sign-in", async () => {
  const now = Math.floor(Date.now() / 1000);
  await browser({}, async (jar) => {
    assert.equal(await S.renewSession({ ...CUSTOMER, iat: now - 60, auth: now - 60 }), false);
    assert.equal(await S.renewSession({ ...CUSTOMER, iat: now - 86400, auth: now - 40 * 86400 }), true);
    const s = await verifySession(jar.zg_client);
    assert.equal(s.auth, now - 40 * 86400);
    assert.ok(s.exp - now > 29 * 86400);
    assert.equal(await S.renewSession({ ...CUSTOMER, iat: now - 86400, auth: now - 181 * 86400 }), false);
    assert.equal(await S.renewSession({ ...STAFF, iat: now - 86400, auth: now - 31 * 86400 }), false);
    assert.equal(await S.renewSession({ ...STAFF, mfa: "pending", iat: now - 86400 }), false);
  });
});

test("a database hiccup does not sign anyone out", async () => {
  await browser(await both(), async () => {
    const real = globalThis.fetch;
    globalThis.fetch = async (u, o) =>
      String(u).includes("firestore.googleapis.com") ? new Response("{}", { status: 500 }) : real(u, o);
    try {
      assert.equal((await S.getCustomer()).email, "aisha@x.com");
      await assert.rejects(S.getStaff());
    } finally {
      globalThis.fetch = real;
    }
  });
});

test("signed notes: only for their own purpose, unforged and in time", async () => {
  const n = await signNote("k", "live", { room: "staff" }, 60);
  assert.equal((await readNote("k", "live", n)).room, "staff");
  assert.equal(await readNote("k", "chat-file", n), null);
  assert.equal(await readNote("other", "live", n), null);
  assert.equal(await readNote("k", "live", n.replace(/^./, "x")), null);
  assert.equal(await readNote("k", "live", await signNote("k", "live", {}, -1)), null);
  assert.equal(await verifySession(n), null);
});

test("live changes say what changed and never tell customers about team notes", () => {
  const w = (path, fields) => ({ update: { name: `projects/p/databases/(default)/documents/${path}`, fields } });
  const v = (s) => ({ stringValue: s });
  assert.deepEqual(changesFrom([w("rateLimits/x", {}), w("audit/y", {})]), []);
  const [note] = changesFrom([w("requests/r1/messages/m", { visibility: v("internal") })]);
  assert.equal(note.what, "messages");
  assert.equal(note.customer, false);
  assert.equal(note.chat, "r1");
  const [bill] = changesFrom([w("invoices/i", { customerEmail: v("a@x.com") })]);
  assert.equal(bill.customer, true);
  assert.equal(bill.email, "a@x.com");
  const [out] = changesFrom([w("customers/a@x.com", { sessionsValidFrom: { integerValue: "1" } })]);
  assert.deepEqual([out.customer, out.email], [true, "a@x.com"]);
  assert.equal(changesFrom([w("customers/a@x.com", { name: v("A") })])[0].customer, false);
});

test("pictures are known by their contents, not their name", () => {
  assert.equal(pictureType([0x89, 0x50, 0x4e, 0x47]), "image/png");
  assert.equal(pictureType([...Buffer.from("<svg onload=")]), null);
  assert.equal(isPictureName("a.svg"), false);
  assert.equal(chatPreview({ files: [{ picture: true }, { picture: true }] }), "Sent 2 pictures");
});

test("chat: the owner and staff may enter, another customer may not", async () => {
  await browser({ zg_client: await signSession({ uid: "c2", email: "musa@x.com" }, 3600) }, async () =>
    assert.equal((await chat.chatAccess({ ref: "ZG-PR-2026-0001" })).error.status, 401)
  );
  await browser({}, async () => assert.equal((await chat.chatAccess({ id: "job1" })).error.status, 401));
  await browser({ zg_client: await signSession(CUSTOMER, 3600) }, async () => {
    assert.equal((await chat.chatAccess({ ref: "ZG-PR-2026-0001" })).side, "customer");
    assert.equal((await chat.chatAccess({ id: "job1" })).error.status, 401); // the staff door stays shut
  });
});

test("chat: a repeated send is stored once, team notes stay with staff, and receipts belong to their job and sender", async () => {
  const who = async (cookies, job) => browser(cookies, () => chat.chatAccess(job));
  const jar = await both(),
    staff = await who(jar, { id: "job1" }),
    customer = await who(jar, { ref: "ZG-PR-2026-0001" });
  const sendId = "0123456789abcdef-1";
  await chat.sendChat(customer, { body: "Hello", sendId, internal: true });
  await chat.sendChat(customer, { body: "Hello", sendId });
  await chat.sendChat(staff, { body: "Only us", internal: true });
  const mine = await chat.loadChat("job1", "customer");
  assert.deepEqual(
    mine.map((m) => m.text),
    ["Hello"]
  );
  assert.equal((await chat.loadChat("job1", "staff")).length, 2);
  await assert.rejects(chat.sendChat(customer, { body: "  " }), /Write a message/);
  const stolen = await signNote(process.env.SESSION_SECRET, "chat-file", { job: "job1", who: "sales", path: "p" }, 60);
  await assert.rejects(chat.sendChat(customer, { files: [{ receipt: stolen }] }), /expired/);
  assert.ok((await chat.startChatUpload(customer, { name: "bad.exe", size: 5 })).error);
  assert.ok((await chat.startChatUpload(customer, { name: "big.png", size: 1e12 })).error);
});
