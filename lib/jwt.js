import "server-only";
import { requireSecret } from "./core/secrets.js";
// Small Web-Crypto JWT helpers (work on Node 20+ and Cloudflare Workers).
const enc = new TextEncoder();
export const b64u = (bytes) => {
  let s = "";
  const a = new Uint8Array(bytes);
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const b64uStr = (str) => b64u(enc.encode(str));
export const fromB64u = (s) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  const a = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  return a;
};
export const decodePart = (s) => JSON.parse(new TextDecoder().decode(fromB64u(s)));

async function hmacKey(secret, usage) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}
const secret = () => requireSecret("SESSION_SECRET");

export async function signSession(payload, ttlSeconds) {
  const now = Math.floor(Date.now() / 1000),
    body = b64uStr(JSON.stringify({ ...payload, iat: now, exp: now + ttlSeconds }));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret(), "sign"), enc.encode(body));
  return `${body}.${b64u(sig)}`;
}
export async function verifySession(token) {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return null;
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret(), "verify"), fromB64u(sig), enc.encode(body));
  if (!ok) return null;
  const p = decodePart(body);
  return p.exp > Date.now() / 1000 ? p : null;
}
export async function signRS256(payload, pem) {
  const head = b64uStr(JSON.stringify({ alg: "RS256", typ: "JWT" })),
    body = b64uStr(JSON.stringify(payload));
  const der = fromB64u(
    pem
      .replace(/-----[A-Z ]+-----/g, "")
      .replace(/\s+/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "")
  );
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64u(sig)}`;
}
