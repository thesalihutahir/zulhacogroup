import { getService } from "@/lib/content";
import { MOVED_SERVICES } from "@/lib/core/offer.js";
import { siteUrl } from "@/lib/api";
import { divisionUrl } from "@/lib/core/division-address.js";

/** A service now lives on its division's own address (28 Dec 2026). Old links and search results are sent there; a
 *  service that no longer exists leads to the list of services. */
export async function GET(req, { params }) {
  const { slug } = await params,
    s = (await getService(slug)) || (await getService(MOVED_SERVICES[slug]));
  const to = s ? divisionUrl(s.division, `/services/${s.slug}`) : "/services";
  return Response.redirect(new URL(to, siteUrl()), s ? 308 : 307);
}
