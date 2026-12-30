import crypto from "node:crypto";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { bucket } from "@/lib/firebase-admin";
import { safeName } from "@/lib/format";
import { can } from "@/lib/rbac";
import { RECORD_SCOPES } from "@/lib/core/capabilities.js";
import { ALLOWED_EXT, MAX_FILE_BYTES } from "@/lib/constants";

export const dynamic = "force-dynamic";

const IMAGE_TYPES = /^image\/(png|jpeg|webp|avif)$/;
/** The folders of public pictures, and who may add to each. products: Prices. site: the home pages' pictures. */
const WEBSITE = ["content:edit"];
const CONTENT_TYPES = {
  services: WEBSITE,
  portfolio: WEBSITE,
  posts: WEBSITE,
  faqs: WEBSITE,
  site: WEBSITE,
  products: ["quotes:pricing"],
};

/** The app's file upload, step 1: a one-off upload URL, then the app sends the bytes straight to Cloud Storage.
 *  Default: this person's staff folder (the same folder the website uses); attach with POST /api/admin/files, or to a
 *  company record with POST /api/admin/records {action: "attach"}.
 *  { purpose: "content", type }: a public website picture under public/{type} (as the website's content editor),
 *  PNG, JPG, WebP or AVIF up to 10 MB; `url` in the answer is where the picture will be served.
 *  Body: { name, size, contentType, purpose?, type? }. */
export async function POST(req) {
  const b = await readJson(req);
  if (b?.purpose === "content") return contentImage(b);
  const g = await staffGuard();
  if (g.error) return g.error;
  // Job files (requests:edit), documents kept with company records (receipts, agreements, statements), or
  // governance papers (certificates, signed minutes, register evidence; the directors keep the share registers).
  if (
    !can(g.staff, "requests:edit") &&
    !can(g.staff, "governance:filings") &&
    !can(g.staff, "governance:resolutions") &&
    g.staff.director !== true &&
    !Object.values(RECORD_SCOPES)
      .flat()
      .some((c) => can(g.staff, c))
  )
    return bad("You do not have permission for this action", 403);
  const name = String(b?.name || "").slice(0, 200),
    size = Number(b?.size),
    ext = name.split(".").pop().toLowerCase();
  if (!name || !ALLOWED_EXT.includes(ext)) return bad(`That file type is not accepted. Use ${ALLOWED_EXT.join(", ")}.`);
  if (!(size > 0) || size > MAX_FILE_BYTES)
    return bad(`Files can be up to ${Math.round(MAX_FILE_BYTES / 1048576)} MB.`);
  const path = `staff/${g.staff.uid}/${Date.now()}-${crypto.randomBytes(3).toString("hex").slice(0, 5)}-${safeName(name)}`;
  const contentType = /^[\w.+-]+\/[\w.+-]+$/.test(String(b.contentType || ""))
    ? b.contentType
    : "application/octet-stream";
  const url = await bucket().file(path).uploadSession({ contentType, size });
  return json({ path, url, contentType });
}

async function contentImage(b) {
  const type = String(b.type || "");
  if (!CONTENT_TYPES[type]) return bad("Unknown content type");
  const g = await staffGuard(null);
  if (g.error) return g.error;
  if (!CONTENT_TYPES[type].some((c) => can(g.staff, c))) return bad("You do not have permission for this action", 403);
  const name = String(b?.name || "").slice(0, 200),
    size = Number(b?.size),
    contentType = String(b.contentType || "");
  if (!IMAGE_TYPES.test(contentType) || !(size > 0) || size >= 10 * 1024 * 1024)
    return bad(`${name || "That file"}: use PNG, JPG or WebP under 10 MB.`);
  const path = `public/${type}/${Date.now()}-${crypto.randomBytes(3).toString("hex").slice(0, 5)}-${safeName(name)}`;
  const upload = await bucket().file(path).uploadSession({ contentType, size });
  const served = `https://firebasestorage.googleapis.com/v0/b/${process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET}/o/${encodeURIComponent(path)}?alt=media`;
  return json({ path, url: upload, contentType, publicUrl: served });
}
