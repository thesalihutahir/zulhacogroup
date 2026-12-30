import { json, bad, siteUrl, staffGuard } from "@/lib/api";
import { loadSitePictures } from "@/lib/site-pictures-page";

export const dynamic = "force-dynamic";

/** The home pages' pictures for the app. Changing one goes to POST /api/admin/site-pictures, as on the website. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const pages = await loadSitePictures(g.staff);
  if (!pages) return bad("You do not have permission for this action", 403);
  return json({
    pages: pages.map((p) => ({
      ...p,
      pictures: p.pictures.map(({ id, src, alt, own }) => ({ id, alt, own: !!own, src: new URL(src, siteUrl()).href })),
    })),
  });
}
