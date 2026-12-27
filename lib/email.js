import "server-only";
import { db, FieldValue } from "./firebase-admin";
import { esc } from "./format";
import { isTestEmail, seedingNow } from "./testdata";

const SITE = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export function wrap(title, bodyHtml) {
  return `<div style="font-family:Arial,sans-serif;background:#EFEFEF;padding:24px"><div style="max-width:560px;margin:auto;background:#fff;border-radius:12px;overflow:hidden">
<div style="background:#1C1C1C;border-bottom:4px solid #3A6C8E;color:#FAFAFA;padding:18px 24px;font-size:18px">Zulhaco Group</div>
<div style="padding:24px;color:#1C1C1C;line-height:1.6"><h2 style="margin:0 0 12px;font-weight:normal">${esc(title)}</h2>${bodyHtml}</div>
<div style="padding:16px 24px;background:#1C1C1C;color:#D9D9D9;font-size:12px">Ethics at Heart, Value in Hand. · ${SITE()}</div></div></div>`;
}
export const button = (href, label) =>
  `<p><a href="${esc(href)}" style="display:inline-block;background:#1C1C1C;color:#FAFAFA;padding:12px 22px;border-radius:8px;text-decoration:none">${esc(label)}</a></p>`;

/** Sends via Resend if configured; otherwise logs. Never throws. */
export async function sendEmail({ to, subject, html, event = "email" }) {
  // ".test" addresses (test logins) can never receive mail; while test data is being added, nothing is sent.
  const list = (Array.isArray(to) ? to : [to]).filter(Boolean).filter((e) => !isTestEmail(e));
  if (!list.length) return { skipped: true };
  if (await seedingNow()) return { skipped: true };
  let status = "logged";
  try {
    if (process.env.RESEND_API_KEY) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env.EMAIL_FROM, to: list, subject, html }),
      });
      status = r.ok ? "sent" : `failed:${r.status}`;
    } else console.log(`[email not configured] to=${list.join(",")} subject=${subject}`);
  } catch (e) {
    status = "failed:" + e.message;
  }
  try {
    await db().collection("notifications").add({ at: FieldValue.serverTimestamp(), event, to: list, subject, status });
  } catch {}
  return { status };
}
