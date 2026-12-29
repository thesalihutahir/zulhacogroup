import { bad, json, limited, readJson, staffGuard } from "@/lib/api";
import { startMailUpload } from "@/lib/mail-send";

export const dynamic = "force-dynamic";

/** Attach a file to an email, step 1. Body: { name, size, contentType }. PUT the bytes to `url`, then send the email
 *  with `receipt` in its files. */
export async function POST(req) {
  const g = await staffGuard("mail:open");
  if (g.error) return g.error;
  if (await limited(req, "mail-upload", 60, 10 * 60000)) return bad("Too many files. Try again shortly.", 429);
  const b = (await readJson(req)) || {};
  const r = await startMailUpload(
    g.staff,
    { name: b.name, size: Number(b.size), contentType: b.contentType },
    req.headers.get("origin")
  );
  return r.error ? bad(r.error) : json(r);
}
