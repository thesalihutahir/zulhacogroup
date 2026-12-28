import { cronAuthorized } from "@/lib/cron";
import { bad, json } from "@/lib/api";
import { findBox, receiveMail } from "@/lib/mail";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** An email that arrived at one of our addresses, as it was sent. Only our own Worker may call this (live/mail.js). */
export async function POST(req) {
  if (!cronAuthorized(req)) return bad("Unauthorized", 401);
  const box = await findBox(req.headers.get("x-mail-box"));
  if (!box) return bad("There is no such address here.", 404);
  const r = await receiveMail(box, await req.arrayBuffer(), {
    cut: req.headers.get("x-mail-cut") === "1",
  });
  // copy: whether the Worker also forwards it to Gmail (Settings, Rules and limits).
  return json({ ok: true, ...r, copy: !box.own && (await getSettings()).mailCopies === true });
}
