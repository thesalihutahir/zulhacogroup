import { json, staffGuard } from "@/lib/api";
import { loadMail } from "@/lib/mail";

export const dynamic = "force-dynamic";

/** The Email screen for the app, as on /admin/mail. ?box=prints&view=sent */
export async function GET(req) {
  const g = await staffGuard("mail:open");
  if (g.error) return g.error;
  const q = new URL(req.url).searchParams;
  return json(await loadMail(g.staff, { box: q.get("box") || "all", view: q.get("view") || "inbox" }));
}
