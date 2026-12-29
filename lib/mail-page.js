import "server-only";
import { loadMail, loadMailThread } from "./mail";
import { draftCounts, draftList, draftOn, readyAnswers } from "./mail-send";
import { customerOf, helpersFor } from "./mail-desk";

// What the Email pages and the app show, put together from lib/mail, lib/mail-send and lib/mail-desk.

/** One of the two inboxes, or both ("all", for searching everything). q: { scope, box, view, q, filter, before }. */
export async function loadInbox(staff, q) {
  const scope = ["company", "all"].includes(q.scope) ? q.scope : "mine",
    [v, drafts] = await Promise.all([loadMail(staff, { ...q, scope }), draftCounts(staff, scope)]);
  if (!q.q && (v.view === "drafts" || v.view === "later"))
    v.items = await draftList(staff, { scope, box: v.box, later: v.view === "later" });
  return { ...v, counts: { ...v.counts, ...drafts } };
}
/** One conversation, with the customer behind it, who can answer it, and the ready answers. */
export async function loadConversation(staff, box, id, opts) {
  const t = await loadMailThread(staff, box, id, opts);
  if (!t) return null;
  const [customer, helpers, answers, draft] = await Promise.all([
    customerOf(staff, t.who).catch(() => null), // the email matters more than what stands above it
    t.company ? helpersFor(staff, box) : [],
    t.company ? readyAnswers() : [],
    draftOn(staff, id),
  ]);
  return { ...t, customer, helpers, answers, draft };
}
