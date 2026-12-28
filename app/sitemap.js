import site from "@/lib/site.json";
import { divisionUrl } from "@/lib/core/division-address.js";
import { getServices, getPosts, getPortfolio, getFaqs } from "@/lib/content";

export const revalidate = 3600;
export default async function sitemap() {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const [svcs, posts, work, faqs] = await Promise.all([getServices(), getPosts(), getPortfolio(), getFaqs()]);
  // Sections with nothing published yet are left out, as they are in the menus.
  const fixed = [
    "",
    "/about",
    "/services",
    work.length && "/portfolio",
    posts.length && "/insights",
    faqs.length && "/faq",
    "/contact",
    "/request-quote",
    "/donate",
    "/privacy",
    "/terms",
    "/cookies",
  ]
    .filter((p) => p !== 0 && p !== false)
    .map((p) => ({ url: base + p }));
  const divs = site.divisions.map((d) => ({ url: new URL(divisionUrl(d.slug), base).href }));
  return [
    ...fixed,
    ...divs,
    ...svcs.map((s) => ({ url: new URL(divisionUrl(s.division, `/services/${s.slug}`), base).href })),
    ...posts.map((p) => ({ url: `${base}/insights/${p.slug}` })),
  ];
}
