import "server-only";
import { db, FieldValue, snap } from "./firebase-admin";
import { requireSecret } from "./core/secrets.js";
import { generateSecret, verifyTotp, recoveryCodes, sha256Hex, normalizeRecovery } from "./core/totp.js";

// The authenticator secret is stored encrypted (AES-GCM) with a key derived from MFA_ENCRYPTION_KEY.
const b64 = (u8) => btoa(String.fromCharCode(...u8)),
  unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function key() {
  const secret = requireSecret("MFA_ENCRYPTION_KEY");
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${secret}|mfa`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encrypt(text) {
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    ct = new Uint8Array(
      await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(text))
    );
  return `${b64(iv)}.${b64(ct)}`;
}
async function decrypt(blob) {
  const [iv, ct] = blob.split(".");
  return new TextDecoder().decode(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await key(), unb64(ct))
  );
}

const ref = (uid) => db().collection("staffSecurity").doc(uid);
/** strict: a failed read throws instead of looking like "no two-factor", so a database hiccup can never skip the second step. */
export async function getSecurity(uid, { strict = false } = {}) {
  try {
    const d = await ref(uid).get();
    return d.exists ? snap(d) : null;
  } catch (e) {
    if (strict) throw e;
    return null;
  }
}
export const startEnroll = async (uid) => {
  const secret = generateSecret();
  await ref(uid).set({ pendingEnc: await encrypt(secret), startedAt: Date.now() }, { merge: true });
  return secret;
};

export async function confirmEnroll(uid, code) {
  const sec = await getSecurity(uid);
  if (!sec?.pendingEnc) throw new Error("Start the setup again.");
  const secret = await decrypt(sec.pendingEnc),
    step = await verifyTotp(secret, code);
  if (step === null) throw new Error("That code is not right. Check the time on your phone and try again.");
  const codes = recoveryCodes(8),
    hashes = await Promise.all(codes.map(sha256Hex));
  await ref(uid).set({
    enabled: true,
    secretEnc: await encrypt(secret),
    pendingEnc: FieldValue.delete(),
    recovery: hashes,
    lastStep: step,
    enrolledAt: Date.now(),
  });
  return codes;
}
/** Sign-in challenge: an authenticator code, or one recovery code (each works once, also when two requests bring the same
 *  code at the same moment: it is checked and used up in one step).
 *  Five wrong tries lock the account's second step for 10 minutes, whichever server handles the attempts. */
export async function verifyChallenge(uid, { code, recovery }) {
  const hash = recovery ? await sha256Hex(normalizeRecovery(recovery)) : null;
  return db().runTransaction(async (tx) => {
    const d = await tx.get(ref(uid)),
      sec = d.exists ? snap(d) : null;
    if (!sec?.enabled) return { ok: true };
    if ((sec.lockedUntil || 0) > Date.now()) return { ok: false, locked: true };
    const fail = () => {
      const fails = (sec.fails || 0) + 1;
      tx.update(ref(uid), fails >= 5 ? { fails: 0, lockedUntil: Date.now() + 10 * 60000 } : { fails });
      return { ok: false, locked: fails >= 5 };
    };
    if (recovery) {
      const left = (sec.recovery || []).filter((x) => x !== hash);
      if (left.length === (sec.recovery || []).length) return fail();
      tx.update(ref(uid), { recovery: left, lastRecoveryAt: Date.now(), fails: 0, lockedUntil: 0 });
      return { ok: true, usedRecovery: true, left: left.length };
    }
    const step = await verifyTotp(await decrypt(sec.secretEnc), code, { afterStep: sec.lastStep ?? -1 });
    if (step === null) return fail();
    tx.update(ref(uid), { lastStep: step, fails: 0, lockedUntil: 0 });
    return { ok: true };
  });
}
export async function disableMfa(uid) {
  await ref(uid).delete();
}
export async function newRecovery(uid) {
  const codes = recoveryCodes(8);
  await ref(uid).update({ recovery: await Promise.all(codes.map(sha256Hex)) });
  return codes;
}
