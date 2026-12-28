import "server-only";
import { headers } from "next/headers";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { getStaff, getCustomer } from "./session";
import { can } from "./rbac";
import { db, snap } from "./firebase-admin";
import { requireSecret } from "./core/secrets.js";
import { overLimit } from "./rate-limit";

export const json = (data, status = 200) => NextResponse.json(data, { status });
export const bad = (error, status = 400) => NextResponse.json({ error }, { status });
export const newSalt = () => crypto.randomBytes(12).toString("hex");
// Tracking links are HMAC-signed from the reference + customer email + salt, so nothing secret is stored.
export function trackKeyFor(r) {
  const secret = requireSecret("LINK_SECRET");
  return crypto
    .createHmac("sha256", secret)
    .update(`${r.ref}|${r.customerEmail}|${r.salt || ""}`)
    .digest("hex")
    .slice(0, 40);
}
/** staffGuard for actions two kinds of role may do: passes when the person holds any of the capabilities. */
export async function staffGuardAny(caps, division) {
  let g;
  for (const c of caps) {
    g = await staffGuard(c, division);
    if (!g.error) return g;
  }
  return g;
}
const same = (a, b) => {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
export const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
/** Where a client follows a job: their account (they sign in with the email on the request). */
export const trackUrl = (r) => `${siteUrl()}/account/jobs/${encodeURIComponent(r.ref)}`;

const hits = new Map();
const clientIp = (req) =>
  (req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
/** Rate limit per client address. A quick in-memory check on this server instance first, then (unless
 *  `shared: false`, for frequent harmless calls) a Firestore count that all instances share. */
export async function limited(req, name, max = 10, windowMs = 60000, { shared = true } = {}) {
  const ip = clientIp(req);
  const k = `${name}:${ip}`,
    now = Date.now();
  const arr = (hits.get(k) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  hits.set(k, arr);
  if (hits.size > 5000) hits.clear();
  if (arr.length > max) return true;
  return shared ? overLimit(k, max, windowMs, now) : false;
}
/** Browsers send an Origin header on form and fetch posts. If it names another site, the request did not come from our pages. */
export async function sameOrigin() {
  try {
    const h = await headers(),
      o = h.get("origin");
    if (!o) return true;
    return new URL(o).host === (h.get("x-forwarded-host") || h.get("host"));
  } catch {
    return true;
  }
}
/** Reads a JSON body, refusing anything over 1 MB. */
export async function readJson(req) {
  try {
    const t = await req.text();
    return t.length > 1_000_000 ? null : JSON.parse(t);
  } catch {
    return null;
  }
}

/** Staff guard for API routes. Returns { staff } or { error }. */
export async function staffGuard(perm, division = null, { allowEnroll = false } = {}) {
  if (!(await sameOrigin())) return { error: bad("Request blocked: it did not come from this site.", 403) };
  let staff;
  try {
    staff = await getStaff();
  } catch (e) {
    return { error: bad(e.message, 503) }; // a database hiccup, not a sign-out: the app must keep its session
  }
  if (!staff) return { error: bad("Not signed in", 401) };
  if (staff.mustEnroll && !allowEnroll) return { error: bad("Set up two-factor sign-in first (open Security).", 403) };
  if (perm && !can(staff, perm, division)) return { error: bad("You do not have permission for this action", 403) };
  return { staff };
}
/** The signed-in customer's email (lower case), or null. Staff sessions do not count as customers. */
export async function customerEmail() {
  const s = await getCustomer();
  return s && s.staff !== true && s.email ? String(s.email).toLowerCase() : null;
}
/** Key check alone (no session). */
export const keyMatches = (requestDoc, key) => !!(key && same(key, trackKeyFor(requestDoc)));
/** Authorise a customer (tracking key or signed-in account) for a request document. */
export async function customerAuth(req, requestDoc, key) {
  if (key && same(key, trackKeyFor(requestDoc))) return true;
  const s = await getCustomer();
  return !!(s && s.staff !== true && s.email && s.email.toLowerCase() === requestDoc.customerEmail);
}
export async function loadRequest(id) {
  const d = await db().collection("requests").doc(id).get();
  return d.exists ? snap(d) : null;
}
export async function loadRequestByRef(ref) {
  const s = await db().collection("requests").where("ref", "==", ref).limit(1).get();
  return s.empty ? null : snap(s.docs[0]);
}

/** Signed unsubscribe link for marketing emails. */
export function unsubToken(email) {
  const secret = requireSecret("LINK_SECRET");
  return crypto
    .createHmac("sha256", secret)
    .update(`unsub|${String(email).toLowerCase()}`)
    .digest("hex")
    .slice(0, 40);
}
export const unsubUrl = (email) => `${siteUrl()}/unsubscribe?e=${encodeURIComponent(email)}&t=${unsubToken(email)}`;
export const validUnsub = (email, t) => same(t, unsubToken(email));
