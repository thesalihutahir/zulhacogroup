import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { audit } from "@/lib/audit";
import { refreshPublicSite } from "@/lib/site-cache";
import { SITE_PICTURES } from "@/lib/core/site-pictures.js";
import { mayChange } from "@/lib/site-pictures-page";
import { ourPicture } from "@/lib/public-picture";

/** Changes one home page picture. { id, url }; no url puts our own picture back. */
export async function POST(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const b = await readJson(req),
    id = String(b?.id || ""),
    page = Object.keys(SITE_PICTURES).find((p) => SITE_PICTURES[p].some((x) => x.id === id));
  if (!page) return bad("Picture not found", 404);
  if (!mayChange(g.staff, page)) return bad("You cannot change this page's pictures.", 403);
  if (b.url && !ourPicture(b.url)) return bad("Upload the picture first.");
  await db()
    .collection("settings")
    .doc("main")
    .set({ pictures: { [id]: b.url || "" }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  refreshPublicSite("settings");
  await audit(g.staff, "site.picture", { id }, { put: b.url ? "own" : "first" });
  return json({ ok: true });
}
