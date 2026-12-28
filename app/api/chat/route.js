import { json, bad, limited, readJson, sameOrigin } from "@/lib/api";
import { chatAccess, loadChat, sendChat } from "@/lib/chat";
import { liveOn } from "@/lib/live";

export const dynamic = "force-dynamic";

/** A job's chat. Staff: ?id=<request id>. Customer: ?ref=<reference> (and &k= from a tracking link). */
export async function GET(req) {
  const q = new URL(req.url).searchParams;
  const a = await chatAccess({ id: q.get("id"), ref: q.get("ref"), k: q.get("k") });
  if (a.error) return a.error;
  return json({ messages: await loadChat(a.request.id, a.side), canSend: a.canSend, live: liveOn() });
}

/** Send. Body: { id | ref, k, body, files: [{ receipt, w, h }], internal, sendId }. Answers with the conversation. */
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "chat", 40, 60000, { shared: false })) return bad("Too many messages. Slow down.", 429);
  const b = await readJson(req);
  const a = await chatAccess(b || {});
  if (a.error) return a.error;
  if (!a.canSend) return bad("You do not have permission for this action", 403);
  let sent;
  try {
    sent = await sendChat(a, b);
  } catch (e) {
    return bad(e.message);
  }
  return json({ ok: true, id: sent.id, messages: await loadChat(a.request.id, a.side) });
}
