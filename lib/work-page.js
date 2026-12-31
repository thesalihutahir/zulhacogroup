import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { SCHEMAS } from "@/lib/schema";
import { getServices } from "@/lib/content";
import { contentDivisionOptions } from "@/lib/content-page";
import { workMonth, workUrl } from "@/lib/core/work.js";

const full = (w) => new URL(workUrl(w), process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").href;
const NAME = Object.fromEntries(contentDivisionOptions().map((o) => [o.value, o.label]));

/** Every piece of finished work, for the admin's "Our work" page and the app. The newest first. */
export async function loadWorkList(staff) {
  const [s, services] = await Promise.all([db().collection("portfolio").limit(300).get(), getServices()]);
  const kind = (r) => services.find((x) => x.division === r.division && x.slug === r.service)?.title || "";
  const rows = s.docs
    .map(snap)
    .filter((r) => can(staff, "content:edit", r.division))
    .sort((a, b) => (b.date || 0) - (a.date || 0) || String(a.title).localeCompare(String(b.title)))
    .map((r) => ({
      id: r.id,
      title: r.title || "(no name)",
      world: r.division || "group",
      division: NAME[r.division] || NAME.group,
      kind: kind(r),
      cover: r.images?.[0] || "",
      pictures: (r.images || []).length,
      when: workMonth(r.date),
      published: r.published === true,
      featured: r.featured === true,
      canPublish: can(staff, "content:publish", r.division),
      url: r.published && r.images?.length ? full(r) : "",
    }));
  return { label: SCHEMAS.portfolio.label, hasDivision: true, rows };
}

/** One piece of work for the editor, or a new one (`id` "new"). Null when it does not exist or is not theirs. */
export async function loadWorkItem(staff, id) {
  let r = null;
  if (id !== "new") {
    const d = await db().collection("portfolio").doc(id).get();
    if (!d.exists) return null;
    r = snap(d);
    if (!can(staff, "content:edit", r.division)) return null;
  }
  const divisions = contentDivisionOptions()
    .filter((o) => can(staff, "content:edit", o.value))
    .map((o) => ({ ...o, canPublish: can(staff, "content:publish", o.value) }));
  const kinds = {};
  for (const s of await getServices()) (kinds[s.division] ||= []).push({ value: s.slug, label: s.title });
  return {
    divisions,
    kinds,
    published: r?.published === true,
    url: r?.published && r.images?.length ? full(r) : "",
    initial: {
      title: r?.title || "",
      division: r?.division || (divisions.length === 1 ? divisions[0].value : ""),
      service: r?.service || "",
      client: r?.client || "",
      description: r?.description || "",
      images: r?.images || [],
      date: new Date(r?.date || Date.now()).toISOString().slice(0, 10),
      featured: r?.featured === true,
    },
  };
}
