import site from "@/lib/site.json";
import { getServices, getPosts } from "@/lib/content";

export const dynamic = "force-dynamic";
export default async function sitemap() {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const fixed = ["", "/about", "/divisions", "/portfolio", "/insights", "/faq", "/contact", "/request-quote", "/donate", "/careers", "/privacy", "/terms", "/cookies"].map((p) => ({ url: base + p }));
  const divs = site.divisions.map((d) => ({ url: `${base}/divisions/${d.slug}` }));
  const [svcs, posts] = await Promise.all([getServices(), getPosts()]);
  return [...fixed, ...divs, ...svcs.map((s) => ({ url: `${base}/services/${s.slug}` })), ...posts.map((p) => ({ url: `${base}/insights/${p.slug}` }))];
}
