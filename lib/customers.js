import "server-only";
import { db } from "./firebase-admin";

export const customerId = (email) => String(email).toLowerCase().replace(/\//g, "_");
/** Whether a customer wants routine progress emails. Essential emails (quotes, security links) are always sent. */
export async function wantsUpdates(email) {
  try {
    const d = await db().collection("customers").doc(customerId(email)).get();
    return d.exists ? d.data().prefs?.emailUpdates !== false : true;
  } catch {
    return true;
  }
}
