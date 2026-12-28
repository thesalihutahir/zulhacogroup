import "server-only";
import crypto from "crypto";
import { requireSecret } from "./core/secrets.js";
import { siteUrl } from "./api";
import { codeText } from "./core/counter.js";

/** Short signed codes for the "Is this genuine?" check and the collection code.
 *  kind: r = receipt (invoice number), c = credit note (number), p = payslip (id), o = order collection (ref),
 *  t = payment slip (our transfer's id), g = donation receipt (id).
 *  The signature is 8 letters/digits from an HMAC, so a code cannot be guessed or edited. */
export const KINDS = {
  r: "Receipt",
  c: "Credit note",
  p: "Payslip",
  o: "Collection code",
  t: "Payment slip",
  g: "Donation receipt",
};
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function sigFor(kind, key) {
  const h = crypto.createHmac("sha256", requireSecret("LINK_SECRET")).update(`verify|${kind}|${key}`).digest();
  let s = "";
  for (let i = 0; i < 8; i++) s += ALPHA[h[i] % ALPHA.length];
  return s;
}
export const sigOk = (kind, key, sig) => {
  if (!KINDS[kind] || typeof sig !== "string" || sig.length !== 8) return false;
  const a = Buffer.from(sigFor(kind, key)),
    b = Buffer.from(sig.toUpperCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
/** Path and full link for a code, plus the short text printed under the QR code. */
export const verifyPath = (kind, key) => `/v/${kind}/${encodeURIComponent(key)}/${sigFor(kind, key)}`;
export const verifyUrl = (kind, key) => `${siteUrl()}${verifyPath(kind, key)}`;
export const shortCode = (kind, key) => `${key} · ${sigFor(kind, key)}`;
/** The collection code of a job as customers read it: "K7M4 PX2R". Printed on every receipt of the job. */
export const collectText = (ref) => (ref ? codeText(sigFor("o", ref)) : null);
/** A fingerprint of frozen numbers, printed on the paper and shown in the admin, so a copy can be matched. */
export const fingerprint = (data) => {
  const h = crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex").toUpperCase();
  return `${h.slice(0, 4)}-${h.slice(4, 8)}`;
};
