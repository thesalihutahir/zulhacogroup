import "server-only";
import { memo } from "./memo";
import { db, ser, firebaseReady } from "./firebase-admin";
import site from "./site.json";
import { slugify } from "./format";

export const divisions = site.divisions;
export const getDivision = (slug) => site.divisions.find((d) => d.slug === slug);

// Defaults so the site works before any content is entered in the admin.
const defaultServices = site.divisions.flatMap((d, di) =>
  d.services.map((title, i) => ({
    id: `default-${d.slug}-${i}`,
    division: d.slug,
    title,
    slug: slugify(title),
    summary: "",
    body: "",
    images: [],
    published: true,
    order: di * 100 + i,
    isDefault: true,
  }))
);

async function list(coll, { limit = 200 } = {}) {
  if (!firebaseReady()) return null;
  // public pages read this on every visit: keep a copy for a minute
  return memo(`content:${coll}:${limit}`, 60000, async () => {
    try {
      const s = await db().collection(coll).limit(limit).get();
      return s.docs.map((d) => ({ id: d.id, ...ser(d.data()) }));
    } catch (e) {
      console.error("content list failed", coll, e.message);
      return null;
    }
  });
}
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

export async function getServices(division) {
  const rows = await list("services");
  const all = rows && rows.length ? rows.filter((r) => r.published) : defaultServices;
  return all.filter((s) => !division || s.division === division).sort(byOrder);
}
export async function getService(slug) {
  return (await getServices()).find((s) => s.slug === slug) || null;
}
export async function getPortfolio(division) {
  const rows = (await list("portfolio")) || [];
  return rows
    .filter((r) => r.published && (!division || r.division === division))
    .sort((a, b) => (b.date || 0) - (a.date || 0));
}
export async function getPosts() {
  const rows = (await list("posts")) || [];
  return rows.filter((r) => r.published).sort((a, b) => (b.date || 0) - (a.date || 0));
}
export async function getPost(slug) {
  return (await getPosts()).find((p) => p.slug === slug) || null;
}
export async function getFaqs() {
  const rows = (await list("faqs")) || [];
  return rows.filter((r) => r.published).sort(byOrder);
}

export async function getTestimonials(division) {
  const rows = (await list("testimonials")) || [];
  return rows
    .filter((r) => r.status === "approved" && (!division || r.division === division))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 6);
}

export async function getJobs() {
  const rows = (await list("jobs")) || [];
  const today = new Date(Date.now() + 3600000).toISOString().slice(0, 10);
  return rows
    .filter((j) => j.published && (!j.closingDate || j.closingDate >= today))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}
export async function getJob(slug) {
  return (await getJobs()).find((j) => j.slug === slug) || null;
}
