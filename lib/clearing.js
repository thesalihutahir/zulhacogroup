import "server-only";
import { db } from "./firebase-admin";

// While the test data is being cleared, no money may start to move and nothing from Paystack is written down: it
// would land between "this is real" and "delete the rest". Paystack repeats a message we do not accept.
export const CLEARING_MS = 10 * 60000;
const ref = () => db().collection("system").doc("testdata");

export async function clearingNow() {
  const d = await ref().get();
  return d.exists && (d.data().clearingUntil || 0) > Date.now();
}
export async function notWhileClearing() {
  if (await clearingNow()) throw new Error("The test records are being cleared. Try again in a few minutes.");
}
