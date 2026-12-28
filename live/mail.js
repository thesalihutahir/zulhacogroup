// An email arriving at one of our addresses (Cloudflare Email Routing hands it to this Worker). Two things happen to it,
// and one failing never stops the other: it is forwarded to the Gmail it has always gone to, and it is kept for the
// admin's Email page (/api/mail/in). Only when both fail is the sender's server asked to try again.
import { boxOf, forwards } from "../lib/core/mailboxes.js";

// Bigger ones are kept without their attachments, which stay in Gmail: a Worker has little memory.
export const WHOLE = 12 * 1024 * 1024;
const START = 1024 * 1024;

export async function takeMail(message, env, call) {
  const box = boxOf(message.to);
  if (!box) return message.setReject("There is no such address here.");
  const to = forwards(env.MAIL_FORWARD)[box],
    raw = await new Response(message.raw).arrayBuffer(),
    cut = raw.byteLength > WHOLE;
  const failed = [];
  if (to) await message.forward(to).catch((e) => failed.push(`forward: ${e.message}`));
  else failed.push("forward: no address set");
  const forwarded = !failed.length;
  let kept = false;
  try {
    const r = await call(
      new Request("https://zulhacogroup.com/api/mail/in", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.CRON_SECRET}`,
          "Content-Type": "message/rfc822",
          "x-mail-box": box,
          ...(cut ? { "x-mail-cut": "1" } : {}),
        },
        body: cut ? raw.slice(0, START) : raw,
      })
    );
    kept = r.ok;
    if (!r.ok) failed.push(`keep: ${r.status} ${(await r.text()).slice(0, 200)}`);
  } catch (e) {
    failed.push(`keep: ${e.message}`);
  }
  if (failed.length) console.error(`mail to ${box}@: ${failed.join("; ")}`);
  if (!forwarded && !kept) throw new Error("The email could not be delivered. Try again later.");
}
