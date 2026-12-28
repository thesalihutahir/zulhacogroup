import "server-only";
import crypto from "crypto";
import { adminAuth, db } from "./firebase-admin";

// "Is it really you?" before a director sends money alone: their password typed again just now, or a fingerprint on a
// phone they trusted earlier with their password. The user chose this alone for now (28 December 2026); a live face check
// may be added here later.
const FRESH = 180; // seconds a typed password counts for
const PHONE_DAYS = 90;
const phones = () => db().collection("staffPhones");
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
const no = (message, code) => Object.assign(new Error(message), { code });

async function freshPassword(staff, idToken) {
  let t;
  try {
    t = await adminAuth().verifyIdToken(String(idToken));
  } catch {
    throw no("Type your password again.", "bad_password");
  }
  if (t.uid !== staff.uid || t.staff !== true || Date.now() / 1000 - (t.auth_time || 0) > FRESH)
    throw no("Type your password again.", "bad_password");
}

/** The app keeps the returned key behind the phone's fingerprint. Only its hash is kept here. */
export async function trustPhone(staff, idToken) {
  await freshPassword(staff, idToken);
  const id = crypto.randomBytes(12).toString("hex"),
    secret = crypto.randomBytes(32).toString("hex");
  const old = await phones().where("uid", "==", staff.uid).limit(20).get();
  await phones()
    .doc(id)
    .create({ uid: staff.uid, hash: hash(secret), createdMs: Date.now() });
  // One phone at a time: a lost phone stops counting as soon as the new one is trusted.
  for (const d of old.docs) await d.ref.delete();
  return `${id}.${secret}`;
}
export async function forgetPhones(staff) {
  const all = await phones().where("uid", "==", staff.uid).limit(20).get();
  for (const d of all.docs) await d.ref.delete();
}

async function trustedPhone(staff, phoneKey) {
  const [id, secret = ""] = String(phoneKey).split("."),
    d = /^[0-9a-f]{24}$/.test(id) ? await phones().doc(id).get() : null,
    p = d?.exists ? d.data() : null;
  const person = p && (await db().collection("staff").doc(staff.uid).get()),
    // "Sign out everywhere" also stops the fingerprint.
    since = Math.max(Date.now() - PHONE_DAYS * 864e5, (person?.exists && person.data().sessionsValidFrom) || 0);
  if (
    !p ||
    p.uid !== staff.uid ||
    p.createdMs < since ||
    !crypto.timingSafeEqual(Buffer.from(hash(secret)), Buffer.from(p.hash))
  )
    throw no("Use your password this time. This phone's fingerprint is not set up for sending money.", "bad_phone");
}

/** Throws unless the person just proved who they are. */
export async function proveIdentity(staff, { idToken, phoneKey } = {}) {
  if (phoneKey) return trustedPhone(staff, phoneKey);
  if (idToken) return freshPassword(staff, idToken);
  throw no(
    "Confirm with your password first. If you do not see where, update the app or use the website.",
    "need_password"
  );
}
