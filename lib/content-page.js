import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { SCHEMAS } from "@/lib/schema";
import { divisions } from "@/lib/content";

const divName = (slug) => divisions.find((d) => d.slug === slug)?.name || (slug === "group" ? "Group" : "");
export const contentDivisionOptions = () => [
  ...divisions.map((d) => ({ value: d.slug, label: d.name })),
  { value: "group", label: "Group (general)" },
];

/** A content type's list (website page and /api/app/content/{type}). Null for an unknown type. */
export async function loadContentList(type) {
  const schema = SCHEMAS[type];
  if (!schema) return null;
  const s = await db().collection(type).limit(300).get();
  const hasDivision = schema.fields.some((f) => f.key === "division");
  const rows = s.docs
    .map(snap)
    .sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a[schema.titleKey]).localeCompare(String(b[schema.titleKey]))
    )
    .map((r) => ({
      id: r.id,
      title: r[schema.titleKey] || "(untitled)",
      division: hasDivision ? divName(r.division) : null,
      published: !!r.published,
    }));
  return { label: schema.label, hasDivision, rows };
}

/** One content item for the editor, or a new one (`id` "new"). Null when the type or item does not exist. */
export async function loadContentItem(staff, type, id) {
  const schema = SCHEMAS[type];
  if (!schema) return null;
  let initial = {};
  if (id !== "new") {
    const d = await db().collection(type).doc(id).get();
    if (!d.exists) return null;
    initial = snap(d);
  }
  return {
    schema,
    initial,
    canPublish: can(staff, "content:publish", initial.division || null),
    divisions: divisions.map((d) => ({ slug: d.slug, name: d.name })),
  };
}
