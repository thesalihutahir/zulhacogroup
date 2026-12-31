// "Start fresh": the one-time deletion of every record, real money included, before the real start.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.PAYSTACK_SECRET_KEY = "sk_live_payments";
process.env.PAYSTACK_TRANSFER_KEY = "rk_live_sending";
process.env.CLEAR_SETTLE_MS = "0";
process.env.PROTECTED_SUPER_ADMIN_UID = "super";
const { db } = await import("../../lib/firebase-admin.js");
const { postJournal, loadBalances } = await import("../../lib/ledger.js");
const T = await import("../../lib/testdata.js");
const { beforeFresh, freshStart, clearingNow } = await import("../../lib/clearing.js");
const { accountPayment } = await import("../../lib/pay-accounts.js");
const { nextRef } = await import("../../lib/refs.js");
const route = await import("../../app/api/admin/testdata/route.js");
const { signSession } = await import("../../lib/jwt.js");
const L = await import("../../lib/core/ledger.js");

const google = globalThis.fetch;
const res = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status });
const accounts = [],
  files = [];
let filesDown = false;
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url?.url || url));
  if (u.pathname.endsWith("accounts:batchGet"))
    return res(200, {
      users: ["super", "boss", "client", "tester"].map((id) => ({
        localId: id,
        email: id === "tester" ? "ceo@zulhaco.test" : `${id}@x.com`,
      })),
    });
  if (u.pathname.endsWith("accounts:batchDelete")) {
    accounts.push(...JSON.parse(opts.body).localIds);
    return res(200, {});
  }
  if (u.host === "storage.googleapis.com") {
    if (filesDown) return res(500, {});
    files.push(decodeURIComponent(u.pathname.split("/o/")[1]));
    return res(204, null);
  }
  if (u.host === "api.paystack.co") throw new Error("Start fresh must not depend on Paystack");
  return google(url, opts);
};
const set = (c, id, x) => db().collection(c).doc(id).set(x);
const ids = async (c) => (await db().collection(c).get()).docs.map((d) => d.id).sort();

const STAYS = {
  settings: "main",
  roles: "custom",
  staff: "boss",
  priceItems: "cards",
  portfolio: "p",
  companyDocs: "cac",
  registers: "r",
  resolutions: "r",
  mailboxes: "contact",
  hr_profiles: "boss",
};
for (const [c, id] of Object.entries(STAYS)) await set(c, id, { kept: true });
await set("settings", "main", { ledgerLockedThrough: "2026-12", vatRate: 7.5 });
await set("companyDocs", "cac", { file: { path: "staff/boss/cac.pdf" } });
await set("staff", "tester", { testData: true, email: "ceo@zulhaco.test" });
const ALL = [...T.BUSINESS_COLLECTIONS, ...T.FRESH_ONLY];
for (const c of ALL) await set(c, "x", { some: "record" });
await set("requests/x/messages", "m", { text: "hi" });
await set("bills", "x", { bill: { path: "staff/boss/receipt.pdf" }, also: "staff/boss/cac.pdf" });
await set("files", "x", { path: "files/x/art.pdf" });
await set("applications", "x", { cv: "applications/anon/cv.pdf", site: "public/services/a.jpg" });
await set("counters", `PR-${new Date(Date.now() + 3600000).getUTCFullYear()}`, { n: 41 });
await set("pushSubs", "customer", { email: "client@x.com", staff: false });
await set("pushSubs", "staff", { uid: "boss", staff: true });
await postJournal({
  id: "real",
  date: Date.parse("2027-01-02T12:00:00Z"),
  memo: "Real payment",
  source: { type: "payment", id: "x" },
  lines: L.customerPayment({ division: "prints", amount: 100000, method: "paystack" }),
  by: "x",
});

test("the copy holds the records, but no saved cards", async () => {
  const c = await T.copyOfRecords();
  assert.equal(c.bills[0].bill.path, "staff/boss/receipt.pdf");
  assert.deepEqual(
    c.requests[0].messages.map((m) => m.text),
    ["hi"]
  );
  assert.ok(c.moniepointAlerts && c.suppliers);
  assert.ok(!c.savedCards && !c.settings && !c.staff);
});

test("only the Super Admin, with the words and the password", async () => {
  await set("staff", "super", { email: "super@x.com", active: true });
  await set("staff", "boss", { email: "boss@x.com", active: true, assignments: [{ roleId: "ceo", divisions: ["*"] }] });
  const send = async (uid, body) => {
    globalThis.__cookies = { zg_admin: await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 600) };
    const r = await route.POST(
      new Request("http://localhost/api/admin/testdata", { method: "POST", body: JSON.stringify(body) })
    );
    return { status: r.status, ...(await r.json()) };
  };
  assert.equal((await send("boss", { action: "fresh", confirm: "START FRESH" })).status, 403);
  assert.match((await send("super", { action: "fresh", confirm: "CLEAR" })).error, /START FRESH/);
  assert.match((await send("super", { action: "fresh", confirm: "start fresh" })).error, /password/);
  assert.match((await send("super", { action: "fresh", confirm: "START FRESH", idToken: "x.y.z" })).error, /password/);
  assert.match((await send("super", { action: "golive", confirm: "GO LIVE" })).error, /website/);
  assert.equal((await ids("orders")).length, 1);
});

test("a payment under way stops it, and it can be tried again", async () => {
  await set("paymentAttempts", "NOW", { status: "pending", createdMs: Date.now() });
  await assert.rejects(T.startFresh({ by: "super" }), /last hour/);
  assert.equal(await clearingNow(), false);
  assert.equal(await freshStart(), 0);
  await set("paymentAttempts", "NOW", { status: "success", createdMs: Date.now() });
});

test("every record goes, real money included; staff, settings, prices and company papers stay", async () => {
  await T.startFresh({ by: "super" });
  for (const c of ALL) assert.deepEqual(await ids(c), [], c);
  assert.deepEqual(await ids("requests/x/messages"), []);
  for (const [c, id] of Object.entries(STAYS)) assert.ok((await ids(c)).includes(id), c);
  assert.ok(!(await ids("staff")).includes("tester"));
  assert.deepEqual(accounts.sort(), ["client", "tester"]);
  assert.deepEqual(await ids("pushSubs"), ["staff"]);
  for (const f of ["staff/boss/receipt.pdf", "files/x/art.pdf", "applications/anon/cv.pdf"])
    assert.ok(files.includes(f), f);
  assert.ok(!files.includes("staff/boss/cac.pdf"), "a company paper's file stays");
  assert.ok(!files.some((f) => f.startsWith("public/")));
  const s = (await db().collection("settings").doc("main").get()).data();
  assert.equal(s.vatRate, 7.5);
  assert.equal(s.ledgerLockedThrough, "", "the opening balance can be posted");
  assert.match(await nextRef("prints"), /-0001$/);
});

test("it works once, and test data is off for good", async () => {
  await assert.rejects(T.startFresh({ by: "super" }), /only once/);
  await assert.rejects(T.clearAll({ by: "super" }), /switched off/);
  await assert.rejects(T.seedAll({ origin: "http://x", by: "super" }), /switched off/);
});

test("an opening balance can be entered: money places against retained profit, not income", async () => {
  await postJournal({
    date: Date.now(),
    memo: "Opening balance",
    source: { type: "manual" },
    lines: [
      { account: "1000", debit: 25000050, credit: 0, division: null },
      { account: "1050", debit: 1000000, credit: 0, division: null },
      { account: "3100", debit: 0, credit: 26000050, division: null },
    ],
    by: "x",
  });
  const rows = await loadBalances(),
    sheet = L.balanceSheet(rows);
  assert.equal(sheet.totalAssets, 26000050);
  assert.ok(sheet.balanced);
  assert.equal(sheet.earnings, 0);
});

test("Paystack rows from before the start do not come back", async () => {
  const at = await freshStart(),
    iso = (ms) => new Date(ms).toISOString();
  const row = (ms) => ({
    status: "success",
    reference: `R${ms}`,
    amount: 100000,
    channel: "dedicated_nuban",
    paid_at: iso(ms),
    created_at: iso(ms),
    metadata: { receiver_account_number: "0123456789" },
    authorization: { receiver_bank_account_number: "0123456789" },
  });
  assert.equal(await accountPayment(row(at - 5000)), "unknown");
  assert.deepEqual(await ids("paymentAttempts"), []);
  assert.equal(await accountPayment(row(at + 5000)), "review", "money that comes later is shown to a person");
  assert.equal(beforeFresh({ settlement_date: iso(at - 9e7), updatedAt: iso(at + 1000) }, at), false);
  assert.equal(beforeFresh({}, at), false, "a row without a date is shown");
  assert.equal(beforeFresh(row(at - 5000), 0), false, "nothing is hidden before a fresh start");
});
