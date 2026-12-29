import { bad, json, staffGuard } from "@/lib/api";
import { loadMail, loadMailHome } from "@/lib/mail";
import { loadDraft, sendersFor } from "@/lib/mail-send";
import { loadInbox } from "@/lib/mail-page";

export const dynamic = "force-dynamic";

/** The Email screens for the app. ?home=1 what Email opens with, ?write=1 for writing (&draft: one that was kept), ?scope=mine|company one of the two
 *  inboxes (&box, view, q, filter, before). App versions from before them send only ?box=prints&view=sent. */
export async function GET(req) {
  const g = await staffGuard("mail:open");
  if (g.error) return g.error;
  const q = Object.fromEntries(new URL(req.url).searchParams);
  if (q.home) return json(await loadMailHome(g.staff));
  if (q.write) {
    const [senders, draft] = await Promise.all([sendersFor(g.staff), q.draft ? loadDraft(g.staff, q.draft) : null]);
    return q.draft && !draft ? bad("This draft was sent or deleted.", 404) : json({ senders, draft });
  }
  return json(q.scope ? await loadInbox(g.staff, q) : await loadMail(g.staff, { box: q.box, view: q.view }));
}
