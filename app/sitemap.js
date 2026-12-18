import site from "@/lib/site.json";
import { getServices, getPosts, getPortfolio, getFaqs, getJobs } from "@/lib/content";

export const revalidate = 3600;
export default async function sitemap() {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const [svcs, posts, work, faqs, jobs] = await Promise.all([
    getServices(),
    getPosts(),
    getPortfolio(),
    getFaqs(),
    getJobs(),
  ]);
  // Sections with nothing published yet are left out, as they are in the menus.
  const fixed = [
    "",
    "/about",
    "/divisions",
    work.length && "/portfolio",
    posts.length && "/insights",
    faqs.length && "/faq",
    "/contact",
    "/request-quote",
    "/donate",
    "/careers",
    "/privacy",
    "/terms",
    "/cookies",
  ]
    .filter((p) => p !== 0 && p !== false)
    .map((p) => ({ url: base + p }));
  const divs = site.divisions.map((d) => ({ url: `${base}/divisions/${d.slug}` }));
  return [
    ...fixed,
    ...divs,
    ...svcs.map((s) => ({ url: `${base}/services/${s.slug}` })),
    ...posts.map((p) => ({ url: `${base}/insights/${p.slug}` })),
    ...jobs.map((j) => ({ url: `${base}/careers/${j.slug}` })),
  ];
}
