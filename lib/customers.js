import "server-only";
import { adminAuth } from "./firebase-admin";

export const customerId = (email) => String(email).toLowerCase().replace(/\//g, "_");
/** Someone who can sign in (address confirmed, not switched off) sees news behind the bell, so only others are emailed about messages and proofs. */
export async function hasAccount(email) {
  if (!email) return false;
  try {
    const u = await adminAuth().getUserByEmail(String(email).toLowerCase());
    return u.emailVerified && !u.disabled;
  } catch (e) {
    if (e.code !== "auth/user-not-found") console.error("hasAccount", e.message);
    return false; // not sure: an email too many is better than news nobody sees
  }
}
