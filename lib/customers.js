import "server-only";
import { adminAuth } from "./firebase-admin";

export const customerId = (email) => String(email).toLowerCase().replace(/\//g, "_");
/** Someone with an account sees news behind the bell, so only people without one are emailed about messages and proofs. */
export async function hasAccount(email) {
  if (!email) return false;
  try {
    return !!(await adminAuth().getUserByEmail(String(email).toLowerCase()));
  } catch (e) {
    if (e.code !== "auth/user-not-found") console.error("hasAccount", e.message);
    return false; // not sure: an email too many is better than news nobody sees
  }
}
