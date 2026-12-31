import site from "@/lib/site.json";
import { getSettings } from "@/lib/settings";
import { openDivisions } from "@/lib/core/quote-divisions.js";
import { divisionUrl, quoteUrl } from "@/lib/core/division-address.js";
import { DIVISION_SLUGS } from "@/lib/world";
import { workUrl } from "@/lib/core/work.js";
import { getServices, getPosts, getPortfolio, getFaqs } from "@/lib/content";

export const revalidate = 3600;
export default async function sitemap() {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const [svcs, posts, work, faqs, settings] = await Promise.all([
    getServices(),
    getPosts(),
    getPortfolio(),
    getFaqs(),
    getSettings(),
  ]);
  // Sections with nothing published yet are left out, as they are in the menus.
  const fixed = [
    "",
    "/about",
    "/services",
    work.length && "/portfolio",
    posts.length && "/insights",
    faqs.length && "/faq",
    "/contact",
    settings.donationsEnabled && "/donate",
    "/privacy",
    "/terms",
    "/cookies",
  ]
    .filter((p) => p !== 0 && p !== false)
    .map((p) => ({ url: base + p }));
  const forms = openDivisions(settings).map((d) => ({ url: new URL(quoteUrl(d), base).href }));
  const worked = DIVISION_SLUGS.filter((d) => work.some((w) => w.division === d)),
    more = [
      ...DIVISION_SLUGS.map((d) => divisionUrl(d, "/contact")),
      ...worked.map((d) => divisionUrl(d, "/portfolio")),
    ].map((u) => ({ url: new URL(u, base).href }));
  const divs = site.divisions.map((d) => ({ url: new URL(divisionUrl(d.slug), base).href }));
  return [
    ...fixed,
    ...divs,
    ...forms,
    ...more,
    ...svcs.map((s) => ({ url: new URL(divisionUrl(s.division, `/services/${s.slug}`), base).href })),
    ...work.map((w) => ({ url: new URL(workUrl(w), base).href })),
    ...posts.map((p) => ({
      url: `${base}/insights/${p.slug}`,
      ...(p.date ? { lastModified: new Date(p.date) } : {}),
    })),
  ];
}
