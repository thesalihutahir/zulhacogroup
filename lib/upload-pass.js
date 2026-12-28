import "server-only";
import crypto from "crypto";
import { requireSecret } from "./core/secrets.js";

// A file added to the request form is sent straight to private storage before the person is known (they may sign in
// afterwards, or not at all). The pass proves that this site made the upload, so a request can only attach its own.
const HOURS = 24;
const mark = (path, until) =>
  crypto.createHmac("sha256", requireSecret("LINK_SECRET")).update(`upload|${path}|${until}`).digest("base64url");

export function passFor(path, now = Date.now()) {
  const until = now + HOURS * 3600e3;
  return `${until}.${mark(path, until)}`;
}
export function passOk(path, pass, now = Date.now()) {
  const [until, sig] = String(pass || "").split(".");
  if (!sig || !(Number(until) > now)) return false;
  const a = Buffer.from(sig),
    b = Buffer.from(mark(path, Number(until)));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
