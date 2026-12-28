import { json, bad, limited, readJson, sameOrigin } from "@/lib/api";
import { chatAccess, startChatUpload } from "@/lib/chat";

export const dynamic = "force-dynamic";

/** Attach a file to a chat, step 1. Body: { id | ref, k, name, size, contentType, small }. PUT the bytes to `url`
 *  (and the small copy to `smallUrl`), then send the message with `receipt` (POST /api/chat). */
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "chat-upload", 40, 10 * 60000)) return bad("Too many files. Try again shortly.", 429);
  const b = await readJson(req);
  const a = await chatAccess(b || {});
  if (a.error) return a.error;
  if (!a.canSend) return bad("You do not have permission for this action", 403);
  const r = await startChatUpload(
    a,
    { name: b.name, size: Number(b.size), contentType: b.contentType, small: Number(b.small) || 0 },
    req.headers.get("origin")
  );
  return r.error ? bad(r.error) : json(r);
}
