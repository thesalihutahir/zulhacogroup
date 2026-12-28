import { bad, json, limited, readJson, staffGuard } from "@/lib/api";
import { idempotent } from "@/lib/idempotency";
import { isMove, mayUse, moveMail, sendMail } from "@/lib/mail";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Email from the company's addresses. Body: { action: "send", box, thread?, to, cc, bcc, subject, body, files: [receipt] }
 *  or { action: "read" | "unread" | "done" | "inbox" | "bin", box, id }. */
async function handlePOST(req) {
  const g = await staffGuard("mail:open");
  if (g.error) return g.error;
  const b = await readJson(req);
  if (!b || !(await mayUse(g.staff, b.box))) return bad("You cannot use this address.", 403);
  if (isMove(b.action))
    return (await moveMail(g.staff, b)) ? json({ ok: true }) : bad("That conversation is no longer there.", 404);
  if (b.action !== "send") return bad("Unknown action");
  if (await limited(req, "mail-send", 60, 60 * 60000)) return bad("Too many emails in an hour. Try again later.", 429);
  try {
    return json({
      ok: true,
      ...(await sendMail(g.staff, { ...b, files: Array.isArray(b.files) ? b.files : [] })),
    });
  } catch (e) {
    if (e.say) return bad(e.message);
    throw e;
  }
}
export const POST = idempotent(handlePOST, "mail");
