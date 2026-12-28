import crypto from "crypto";
import { z } from "zod";
import { bucket } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, sameOrigin } from "@/lib/api";
import { ALLOWED_EXT, MAX_FILE_BYTES } from "@/lib/constants";
import { safeName } from "@/lib/format";
import { passFor } from "@/lib/upload-pass";

const schema = z.object({
  name: z.string().min(1).max(200),
  size: z.number().int().min(1).max(MAX_FILE_BYTES),
});

/** A place for one file of the request form. The browser sends the bytes straight to private storage; nothing there can
 *  be read back from the web, and our team can open it only after it is checked. */
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "request-upload", 15, 10 * 60000))
    return bad("Too many files. Wait a few minutes and try again.", 429);
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("That file is empty or larger than 25 MB.");
  if (!ALLOWED_EXT.includes(p.data.name.split(".").pop().toLowerCase())) return bad("We cannot take that type of file.");
  const path = `quarantine/form/${Date.now()}-${crypto.randomBytes(6).toString("hex")}-${safeName(p.data.name)}`;
  const url = await bucket()
    .file(path)
    .uploadSession({ size: p.data.size, origin: req.headers.get("origin") });
  return json({ url, path, pass: passFor(path) });
}
