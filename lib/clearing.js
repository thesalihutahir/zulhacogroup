import "server-only";
import { db } from "./firebase-admin";

// While the test data is being cleared, no money may start to move and nothing from Paystack is written down: it
// would land between "this is real" and "delete the rest". Paystack repeats a message we do not accept.
export const CLEARING_MS = 10 * 60000;
const ref = () => db().collection("system").doc("testdata");

/** When every record was deleted for the real start (lib/testdata.js, startFresh), or 0. What Paystack did before
 *  that moment is part of the opening balance, so it must not come back as something missing from the books. */
export async function freshStart() {
  const d = await ref().get();
  return (d.exists && d.data().freshAt) || 0;
}
/** Did this row from Paystack happen, and end, before the fresh start? */
export function beforeFresh(row, freshAt) {
  const times = ["created_at", "createdAt", "paid_at", "paidAt", "settlement_date", "updatedAt"]
    .map((k) => Date.parse(row?.[k]))
    .filter(Number.isFinite);
  return !!freshAt && times.length > 0 && Math.max(...times) < freshAt;
}

export async function clearingNow() {
  const d = await ref().get();
  return d.exists && (d.data().clearingUntil || 0) > Date.now();
}
export async function notWhileClearing() {
  if (await clearingNow()) throw new Error("The records are being cleared. Try again in a few minutes.");
}
