import "server-only";
import { db, snap } from "./firebase-admin";

const get = async (c, n = 300) => {
  try {
    return (await db().collection(c).limit(n).get()).docs.map(snap);
  } catch {
    return [];
  }
};

/** Content that would hurt search and sharing. Published items only. */
export async function seoIssues() {
  const [services, posts, portfolio] = await Promise.all([get("services"), get("posts"), get("portfolio")]);
  const out = [],
    add = (type, r, title, issue) => out.push({ type, id: r.id, title: r[title] || "(untitled)", issue });
  services
    .filter((s) => s.published)
    .forEach((s) => {
      if ((s.summary || "").trim().length < 40)
        add("services", s, "title", "Summary is missing or too short (aim for 40+ characters)");
      if (!(s.images || []).length) add("services", s, "title", "No image");
      if (!(s.body || "").trim()) add("services", s, "title", "No full description");
    });
  posts
    .filter((p) => p.published)
    .forEach((p) => {
      if ((p.excerpt || "").trim().length < 40) add("posts", p, "title", "Excerpt is missing or too short");
      if (!(p.images || []).length) add("posts", p, "title", "No cover image");
    });
  portfolio
    .filter((p) => p.published)
    .forEach((p) => {
      if (!(p.images || []).length) add("portfolio", p, "title", "No picture, so it does not show on the website");
      if ((p.description || "").trim().length < 20) add("portfolio", p, "title", "Description is missing or too short");
    });
  return out;
}
/** Customers who agreed to marketing emails, in a stable order. */
export async function recipients() {
  try {
    const s = await db().collection("customers").where("prefs.marketing", "==", true).limit(2000).get();
    return s.docs
      .map(snap)
      .filter((c) => c.email)
      .sort((a, b) => a.email.localeCompare(b.email));
  } catch {
    return [];
  }
}
export const loadCampaigns = () => get("campaigns", 200);
export const loadTestimonials = () => get("testimonials", 300);
export const loadBroadcasts = () => get("broadcasts", 100);
export const loadPosts = () => get("posts", 300);
