import { bad, json, staffGuard } from "@/lib/api";
import { loadMail, loadMailHome } from "@/lib/mail";
import { loadDraft } from "@/lib/mail-send";
import { loadInbox } from "@/lib/mail-page";

export const dynamic = "force-dynamic";

/** The Email screens for the app. ?home=1 what Email opens with, ?draft=… one draft, ?scope=mine|company one of the two
 *  inboxes (&box, view, q, filter, before). App versions from before them send only ?box=prints&view=sent. */
export async function GET(req) {
  const g = await staffGuard("mail:open");
  if (g.error) return g.error;
  const q = Object.fromEntries(new URL(req.url).searchParams);
  if (q.home) return json(await loadMailHome(g.staff));
  if (q.draft) {
    const d = await loadDraft(g.staff, q.draft);
    return d ? json(d) : bad("This draft was sent or deleted.", 404);
  }
  return json(q.scope ? await loadInbox(g.staff, q) : await loadMail(g.staff, { box: q.box, view: q.view }));
}
