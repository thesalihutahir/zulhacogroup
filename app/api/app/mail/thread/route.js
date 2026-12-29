import { bad, json, staffGuard } from "@/lib/api";
import { loadConversation } from "@/lib/mail-page";

export const dynamic = "force-dynamic";

/** One conversation for the app. ?box=prints&id=… `designed` is for app versions before the design was shown. */
export async function GET(req) {
  const g = await staffGuard("mail:open");
  if (g.error) return g.error;
  const q = new URL(req.url).searchParams,
    t = await loadConversation(g.staff, q.get("box"), q.get("id"), { app: true });
  if (!t) return bad("Not found", 404);
  return json({ ...t, messages: t.messages.map((m) => ({ ...m, designed: !!m.design })) });
}
