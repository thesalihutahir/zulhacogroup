// Time-based one-time passwords (RFC 6238) using Web Crypto only, so it runs on Cloudflare Workers.
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32Encode(bytes) {
  let bits = 0,
    value = 0,
    out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(str) {
  const clean = String(str).replace(/=+$/, "").replace(/\s+/g, "").toUpperCase();
  let bits = 0,
    value = 0;
  const out = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("Invalid secret");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}
export async function hotp(secret, counter, digits = 6) {
  const key = await crypto.subtle.importKey("raw", base32Decode(secret), { name: "HMAC", hash: "SHA-1" }, false, [
    "sign",
  ]);
  const buf = new ArrayBuffer(8),
    v = new DataView(buf);
  v.setUint32(0, Math.floor(counter / 2 ** 32));
  v.setUint32(4, counter >>> 0);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, buf)),
    off = mac[mac.length - 1] & 15;
  const bin = ((mac[off] & 127) << 24) | (mac[off + 1] << 16) | (mac[off + 2] << 8) | mac[off + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}
export const stepOf = (ms = Date.now()) => Math.floor(ms / 30000);
/** Returns the matching time step (so a code can be refused if it was already used), or null. Allows one step of clock drift. */
export async function verifyTotp(secret, code, { ms = Date.now(), window = 1, afterStep = -1 } = {}) {
  const c = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const now = stepOf(ms);
  for (let w = -window; w <= window; w++) {
    const s = now + w;
    if (s > afterStep && (await hotp(secret, s)) === c) return s;
  }
  return null;
}
export function generateSecret() {
  const b = new Uint8Array(20);
  crypto.getRandomValues(b);
  return base32Encode(b);
}
export const otpauthUri = (issuer, account, secret) =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
export const groupSecret = (s) => s.match(/.{1,4}/g)?.join(" ") || s;
const RC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function recoveryCodes(n = 8) {
  return Array.from({ length: n }, () => {
    const b = new Uint8Array(10);
    crypto.getRandomValues(b);
    const s = Array.from(b, (x) => RC[x % RC.length]).join("");
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });
}
export async function sha256Hex(text) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}
export const normalizeRecovery = (s) =>
  String(s || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^(.{5})(.{5})$/, "$1-$2");
/** Who must use two-factor under the chosen policy. */
export function requiresMfa(mode, staff) {
  if (mode === "all") return true;
  if (mode === "executives")
    return !!staff.protected || (staff.assignments || []).some((a) => ["ceo", "cfo", "super_admin"].includes(a.roleId));
  return false;
}
