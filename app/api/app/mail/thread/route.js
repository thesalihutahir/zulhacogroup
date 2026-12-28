import { bad, json, staffGuard } from "@/lib/api";
import { loadMailThread } from "@/lib/mail";

export const dynamic = "force-dynamic";

/** One conversation for the app. ?box=prints&id=… The app shows the words; the original layout is on the website. */
export async function GET(req) {
  const g = await staffGuard("mail:open");
  if (g.error) return g.error;
  const q = new URL(req.url).searchParams,
    t = await loadMailThread(g.staff, q.get("box"), q.get("id"));
  if (!t) return bad("Not found", 404);
  return json({ ...t, messages: t.messages.map(({ html, ...m }) => ({ ...m, designed: !!html })) });
}
