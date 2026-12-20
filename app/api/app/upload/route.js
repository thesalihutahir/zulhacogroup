import crypto from "node:crypto";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { bucket } from "@/lib/firebase-admin";
import { safeName } from "@/lib/format";
import { ALLOWED_EXT, MAX_FILE_BYTES } from "@/lib/constants";

export const dynamic = "force-dynamic";

/** The app's file upload, step 1: a one-off upload URL in this person's staff folder (the same folder the website
 *  uses). The app sends the bytes straight to Cloud Storage, then attaches the file with POST /api/admin/files.
 *  Body: { name, size, contentType }. */
export async function POST(req) {
  const g = await staffGuard("requests:edit");
  if (g.error) return g.error;
  const b = await readJson(req);
  const name = String(b?.name || "").slice(0, 200),
    size = Number(b?.size),
    ext = name.split(".").pop().toLowerCase();
  if (!name || !ALLOWED_EXT.includes(ext)) return bad(`That file type is not accepted. Use ${ALLOWED_EXT.join(", ")}.`);
  if (!(size > 0) || size > MAX_FILE_BYTES) return bad(`Files can be up to ${Math.round(MAX_FILE_BYTES / 1048576)} MB.`);
  const path = `staff/${g.staff.uid}/${Date.now()}-${crypto.randomBytes(3).toString("hex").slice(0, 5)}-${safeName(name)}`;
  const contentType = /^[\w.+-]+\/[\w.+-]+$/.test(String(b.contentType || "")) ? b.contentType : "application/octet-stream";
  const url = await bucket().file(path).uploadSession({ contentType, size });
  return json({ path, url, contentType });
}
