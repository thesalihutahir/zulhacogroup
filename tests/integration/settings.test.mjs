// Settings saved before a switch existed still come back with that switch, so the phone app can show it.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
const { db } = await import("../../lib/firebase-admin.js");
const { getSettings } = await import("../../lib/settings.js");

test("old saved payment settings get the newer switches, and keep what was saved", async () => {
  await db()
    .collection("settings")
    .doc("main")
    .set({ payments: { methods: { transfer: true, ussd: false, card: true }, useSubaccounts: true } });
  const { payments } = await getSettings();
  assert.deepEqual(payments, {
    methods: { transfer: true, ussd: false, card: true, account: false, bank: false, googlePay: false },
    useSubaccounts: true,
    feeBearer: "account",
    subaccounts: {},
  });
});

const { signSession } = await import("../../lib/jwt.js");
const route = await import("../../app/api/admin/settings/route.js");
const saved = async () => (await db().collection("settings").doc("main").get()).data();
const send = async (body) =>
  route.POST(new Request("http://x/api/admin/settings", { method: "POST", body: JSON.stringify(body) }));
const as = async (uid, roleId) => {
  await db()
    .collection("staff")
    .doc(uid)
    .set({ email: `${uid}@x.com`, name: uid, active: true, assignments: [{ roleId, divisions: ["*"] }] });
  globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600);
};

test("one card saves its own part and leaves the rest alone", async () => {
  await db()
    .collection("settings")
    .doc("main")
    .set({
      phones: ["1"],
      divisionEmails: { prints: "p@x.com" },
      social: { x: "y" },
      spendLimits: { eitherDirectorUpTo: 50000, cfoUpTo: 250000, staffUpTo: 20000 },
      payments: {
        methods: { transfer: true, ussd: false, card: true },
        useSubaccounts: false,
        feeBearer: "account",
        subaccounts: { prints: "ACCT_1" },
      },
      modules: { payroll: false },
    });
  await as("cfo1", "cfo");
  assert.equal((await send({ payments: { methods: { account: true } } })).status, 200);
  assert.equal((await send({ payments: { methods: { googlePay: true } } })).status, 200);
  assert.equal((await send({ phones: ["2"], email: "a@x.com" })).status, 200);
  const s = await saved();
  assert.deepEqual(s.payments.methods, {
    transfer: true,
    ussd: false,
    card: true,
    account: true,
    bank: false,
    googlePay: true,
  });
  assert.deepEqual(s.payments.subaccounts, { prints: "ACCT_1" });
  assert.deepEqual([s.phones, s.divisionEmails, s.social], [["2"], { prints: "p@x.com" }, { x: "y" }]);
  assert.equal(s.spendLimits.staffUpTo, 20000);
  assert.equal(s.modules.payroll, false);
});

test("a technical setting is refused to the CFO, a money setting to the Super Admin", async () => {
  await as("cfo1", "cfo");
  assert.equal((await send({ modules: { payroll: true } })).status, 403);
  await as("tech1", "super_admin");
  assert.equal((await send({ payments: { methods: { card: false } } })).status, 403);
  assert.equal((await send({ lowMoneyBelow: 500000 })).status, 403);
  assert.equal((await send({ modules: { payroll: true } })).status, 200);
  assert.equal((await saved()).payments.methods.card, true);
});
