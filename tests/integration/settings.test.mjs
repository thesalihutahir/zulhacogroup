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
