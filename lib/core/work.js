// Finished work ("Our work"): one saved piece of work, as the admin, the public pages and the Android app all read it.
// Pure. The collection is still called `portfolio`, its older name.
import { divisionUrl, mainUrl } from "./division-address.js";

export const MAX_WORK_PICTURES = 12;

/** Why this cannot go on the website yet, in words for the person publishing it. "" when it can. */
export function workProblem(w) {
  if (!String(w?.title || "").trim()) return "Give it a name first.";
  if (!(w?.images || []).length) return "Add at least one picture before you publish it.";
  return "";
}

/** Its address: from the name, never one another piece of work has. `taken`: the addresses in use. */
export function workSlug(name, taken = []) {
  const base =
    String(name || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "work";
  const used = new Set(taken);
  let slug = base;
  for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Lagos" });
/** "December 2026", or "". */
export const workMonth = (ms) => (Number(ms) > 0 ? MONTH.format(new Date(Number(ms))) : "");

/** What visitors see of a piece of work, and nothing else that is saved with it. `kinds`: { "prints/packaging": "Packaging" }. */
export const publicWork = (r, kinds = {}) => ({
  id: r.id,
  slug: r.slug || r.id,
  division: r.division || "group",
  service: kinds[`${r.division}/${r.service}`] ? r.service : "",
  kind: kinds[`${r.division}/${r.service}`] || "",
  title: r.title || "",
  description: r.description || "",
  client: r.client || "",
  images: r.images || [],
  when: workMonth(r.date),
  date: r.date || 0,
  featured: r.featured === true,
});

/** The published work, those marked for the home page first, then the newest. */
export const publishedWork = (rows, kinds, division) =>
  rows
    .filter((r) => r.published === true && (r.images || []).length && (!division || r.division === division))
    .map((r) => publicWork(r, kinds))
    .sort((a, b) => b.featured - a.featured || b.date - a.date || a.title.localeCompare(b.title));

/** Where its page is: on its division's own address, or on the group's. */
export const workUrl = (w, site) => {
  const path = `/portfolio/${encodeURIComponent(w.slug || w.id)}`;
  return !w.division || w.division === "group" ? mainUrl(path, site) : divisionUrl(w.division, path, site);
};

/** Other work to look at after this one: the same kind first. */
export const moreWork = (all, w, n = 4) =>
  all
    .filter((x) => x.id !== w.id && x.division === w.division)
    .sort((a, b) => (!!w.service && b.service === w.service) - (!!w.service && a.service === w.service))
    .slice(0, n);

/** The filters above a list of work: [{ id, label }], or [] when there is nothing to choose between. */
export function workFilters(items, by, order) {
  const has = order.filter((o) => items.some((w) => w[by] === o.id));
  return has.length > 1 ? [{ id: "", label: "All" }, ...has] : [];
}

/** The pictures of finished work on a division's home page: the work marked for it, then the page's own pictures
 *  (Settings > Home page pictures), or the rest of its published work when the page has none of its own. */
export const homeShots = (work, own = []) => {
  const shot = (w) => ({ id: w.id, src: w.images[0], alt: w.title, own: true, href: workUrl(w) });
  return own.length ? [...work.filter((w) => w.featured).map(shot), ...own] : work.map(shot);
};
