import { bad, json, limited, readJson, staffGuard } from "@/lib/api";
import { saveDraft } from "@/lib/mail-send";

export const dynamic = "force-dynamic";

/** Keeps an email while it is being written, every few seconds. Body: see saveDraft. */
export async function POST(req) {
  const g = await staffGuard("mail:open");
  if (g.error) return g.error;
  if (await limited(req, "mail-draft", 60, 60000, { shared: false })) return bad("Too many changes at once.", 429);
  try {
    return json({ ok: true, draft: await saveDraft(g.staff, (await readJson(req)) || {}) });
  } catch (e) {
    if (e.say) return bad(e.message);
    throw e;
  }
}
