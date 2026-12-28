import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { plainText, sendEach, sender } from "./core/email-send";
import { db, FieldValue } from "./firebase-admin";
import { LOOK, letterHtml } from "./core/email-design.js";
import site from "./site.json";
import { isTestEmail, seedingNow } from "./testdata";

/** Who an email is from and what stands at its foot: the division's own name, address and website, or the Group's. */
export function contactFor(division) {
  const slug = LOOK[division] ? division : "group",
    co = site.company,
    group = slug === "group";
  return {
    name: group ? co.name : `Zulhaco ${slug[0].toUpperCase()}${slug.slice(1)}`,
    legal: co.legal,
    rc: co.rc,
    address: co.address,
    phones: co.phones,
    email: `${group ? "contact" : slug}@${co.domain}`,
    web: group ? co.domain : `${slug}.${co.domain}`,
    pictures: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/brand/email`,
  };
}

/**
 * Sends one of the letters in lib/core/email-letters.js, from the address of the division it is about:
 * sendLetter({ to, event, ...quoteReady({ division, ... }) }). `headers` are extra mail headers.
 */
export function sendLetter({ to, event, subject, letter, headers }) {
  const c = contactFor(letter.division);
  return sendEmail({ to, event, subject, headers, html: letterHtml(letter, c), from: `${c.name} <${c.email}>` });
}

/** Cloudflare's own email sending (the EMAIL binding in wrangler.jsonc). Null off Cloudflare. */
const cloudflare = () => {
  try {
    return getCloudflareContext().env?.EMAIL || null;
  } catch {
    return null;
  }
};
const FROM = () => process.env.EMAIL_FROM || "Zulhaco Group <contact@zulhacogroup.com>";
export const emailService = () =>
  process.env.RESEND_API_KEY && process.env.EMAIL_FROM ? "Resend" : cloudflare() ? "Cloudflare" : null;

const viaResend =
  ({ from, subject, html, text, headers }) =>
  async (to) => {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, html, text, headers }),
    });
    if (!r.ok) throw new Error(String(r.status));
  };

/** Sends through Resend when its key is set, otherwise Cloudflare; with neither it is only logged. Never throws. */
export async function sendEmail({ to, subject, html, event = "email", from = FROM(), headers }) {
  // ".test" addresses (test logins) can never receive mail; while test data is being added, nothing is sent.
  const list = (Array.isArray(to) ? to : [to]).filter(Boolean).filter((e) => !isTestEmail(e));
  if (!list.length) return { skipped: true };
  if (await seedingNow()) return { skipped: true };
  let status = "logged";
  try {
    const service = emailService(),
      message = { subject, html, text: plainText(html), ...(headers ? { headers } : {}) };
    if (service === "Resend") status = await sendEach(list, viaResend({ ...message, from }));
    else if (service) {
      const box = cloudflare();
      status = await sendEach(list, (to) => box.send({ from: sender(from), to, ...message }));
    } else console.log(`[email not configured] to=${list.length} subject=${subject}`);
    if (status.startsWith("failed")) console.error(`[email] ${event}: ${status}`);
  } catch (e) {
    status = "failed:" + e.message;
  }
  try {
    await db().collection("notifications").add({ at: FieldValue.serverTimestamp(), event, to: list, subject, status });
  } catch {}
  return { status };
}
