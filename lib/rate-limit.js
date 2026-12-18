import "server-only";
import crypto from "crypto";
import { db } from "./firebase-admin";

/**
 * Shared rate limit, counted in Firestore so it holds across all server instances (the in-memory one in
 * lib/api.js only sees one instance). Fixed windows: one small document per key and window, which the
 * Firestore TTL policy on `expiresAt` deletes (README §3.6). IP addresses are stored only as a hash.
 * If Firestore can't be reached the request is allowed (and logged): a lockout is worse than a missed limit.
 */
export async function overLimit(key, max, windowMs, now = Date.now()) {
  const bucket = Math.floor(now / windowMs);
  const id = `${crypto.createHash("sha256").update(key).digest("hex").slice(0, 32)}_${bucket}`;
  const ref = db().collection("rateLimits").doc(id);
  try {
    return await db().runTransaction(async (tx) => {
      const d = await tx.get(ref);
      const n = (d.exists ? d.data().n || 0 : 0) + 1;
      tx.set(ref, { n, expiresAt: new Date((bucket + 2) * windowMs) });
      return n > max;
    });
  } catch (e) {
    console.error("rate limit check failed", e.message);
    return false;
  }
}
