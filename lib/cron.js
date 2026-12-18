import "server-only";
import crypto from "crypto";

/** Scheduled jobs send "Authorization: Bearer <CRON_SECRET>" (GitHub Actions, Vercel Cron and Cloudflare all can).
 *  Refuses everything when the secret is not set or too short. Constant-time comparison. */
export function cronAuthorized(req) {
  const secret = String(process.env.CRON_SECRET || "").trim();
  if (secret.length < 32) return false;
  const a = Buffer.from(String(req.headers.get("authorization") || "")),
    b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
