import { bad, json, limited, readJson, staffGuard } from "@/lib/api";
import { idempotent } from "@/lib/idempotency";
import { finishClaim, isMove, mayUse, moveMail, moveMany, startClaim } from "@/lib/mail";
import {
  dropAnswer,
  dropDraft,
  previewDraft,
  queueDraft,
  readyAnswers,
  saveAnswer,
  sendDraft,
  sendMail,
  startForward,
  stopDraft,
} from "@/lib/mail-send";
import { addMailNote, assignMail, peopleFor } from "@/lib/mail-desk";
import { loadConversation, loadInbox } from "@/lib/mail-page";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** For the Email pages: ?thread=…&box=… one conversation, ?people=… names while an address is typed, ?answers=1 the
 *  ready answers, else a list as on /admin/mail/mine (?scope, box, view, q, filter, before). */
export async function GET(req) {
  const g = await staffGuard("mail:open");
  if (g.error) return g.error;
  const q = Object.fromEntries(new URL(req.url).searchParams);
  if (q.people !== undefined) return json({ people: await peopleFor(g.staff, q.people) });
  if (q.answers) return json({ answers: await readyAnswers() });
  if (!q.thread) return json(await loadInbox(g.staff, q));
  const t = await loadConversation(g.staff, q.box, q.thread);
  return t ? json(t) : bad("That conversation is no longer there.", 404);
}

/** What needs no address of its own to be named: { action, draft | id … } */
const PLAIN = {
  claim: (staff, b) => startClaim(staff, b.box),
  claimed: (staff, b) => finishClaim(staff, b.code),
  queue: (staff, b) => queueDraft(staff, b.draft, b.at), // no `at`: in ten seconds, so it can be stopped
  stop: (staff, b) => stopDraft(staff, b.draft),
  sendNow: async (staff, b) => (await sendDraft(String(b.draft || ""), staff)) || { already: true },
  drop: async (staff, b) => ({ dropped: await dropDraft(staff, b.draft) }),
  preview: (staff, b) => previewDraft(staff, b.draft),
  forward: (staff, b) => startForward(staff, b),
  assign: (staff, b) => assignMail(staff, b),
  note: (staff, b) => addMailNote(staff, b),
  saveAnswer: (staff, b) => saveAnswer(staff, b),
  dropAnswer: (staff, b) => dropAnswer(b.id),
};

/** Email from the company's addresses. Body: { action: "send", box, thread?, to, cc, bcc, subject, html | body, files }
 *  or one of the moves, { action: "done", box, id } or for several { action, items: [{ box, id }] },
 *  or one of PLAIN. Writing is kept by /api/admin/mail/draft. */
async function handlePOST(req) {
  const g = await staffGuard("mail:open");
  if (g.error) return g.error;
  const b = await readJson(req);
  if (!b) return bad("Unknown action");
  const claims = b.action === "claim" || b.action === "claimed",
    sends = ["send", "queue"].includes(b.action);
  if (claims && (await limited(req, "mail-claim", 20, 60 * 60000)))
    return bad("Too many tries. Try again in an hour.", 429);
  if (sends && (await limited(req, "mail-send", 60, 60 * 60000)))
    return bad("Too many emails in an hour. Try again later.", 429);
  try {
    if (Object.hasOwn(PLAIN, b.action)) return json({ ok: true, ...(await PLAIN[b.action](g.staff, b)) });
    if (isMove(b.action) && Array.isArray(b.items))
      return json({ ok: true, moved: await moveMany(g.staff, b.items, b.action, b.until) });
    if (!(await mayUse(g.staff, b.box))) return bad("You cannot use this address.", 403);
    if (isMove(b.action))
      return (await moveMail(g.staff, b)) ? json({ ok: true }) : bad("That conversation is no longer there.", 404);
    if (b.action !== "send") return bad("Unknown action");
    return json({ ok: true, ...(await sendMail(g.staff, b)) });
  } catch (e) {
    if (e.say) return bad(e.message);
    throw e;
  }
}
export const POST = idempotent(handlePOST, "mail");
