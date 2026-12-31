import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { SCHEMAS } from "@/lib/schema";
import { slugify } from "@/lib/format";
import { DIVISION_CODES } from "@/lib/constants";
import { audit } from "@/lib/audit";
import { refreshPublicSite } from "@/lib/site-cache";
import { getServices } from "@/lib/content";
import { workProblem, workSlug } from "@/lib/core/work.js";

function clean(schema, data) {
  const out = {};
  for (const f of schema.fields) {
    const v = data[f.key];
    if (f.type === "checkbox") out[f.key] = v === true;
    else if (f.type === "number") out[f.key] = Number.isFinite(Number(v)) ? Number(v) : 0;
    else if (f.type === "date") out[f.key] = v ? new Date(v).getTime() || null : null;
    else if (f.type === "images")
      out[f.key] = (Array.isArray(v) ? v : [])
        .filter((u) => typeof u === "string" && u.startsWith("https://"))
        .slice(0, f.max || 12);
    else if (f.type === "division") out[f.key] = v in DIVISION_CODES ? v : "group";
    else out[f.key] = String(v ?? "").slice(0, f.type === "textarea" ? 20000 : 300);
    if (f.required && !out[f.key] && f.type !== "checkbox") throw new Error(`${f.label} is required`);
  }
  return out;
}

/** The address of a piece of work: kept while it is on the website, so links people shared keep working. */
async function addressOf(coll, id, title, old) {
  if (old?.slug && old.published) return old.slug;
  const s = await coll.limit(300).get();
  return workSlug(
    title,
    s.docs.filter((d) => d.id !== id).map((d) => d.data().slug)
  );
}

export async function POST(req, { params }) {
  const { type } = await params;
  const schema = SCHEMAS[type];
  if (!schema) return bad("Unknown content type", 404);
  const b = await readJson(req);
  const g = await staffGuard("content:edit");
  if (g.error) return g.error;
  const staff = g.staff;
  const coll = db().collection(type);

  if (b?.action === "delete") {
    const d = await coll.doc(String(b.id || "")).get();
    if (!d.exists) return bad("Not found", 404);
    if (!can(staff, "content:publish", d.data().division)) return bad("You cannot delete published content", 403);
    await d.ref.delete();
    refreshPublicSite();
    await audit(staff, `content.delete`, { type, id: d.id });
    return json({ ok: true });
  }
  // One tap in the list: put a finished piece of work on the website, or take it off.
  if (b?.action === "publish" && type === "portfolio") {
    const d = await coll.doc(String(b.id || "")).get();
    if (!d.exists) return bad("Not found", 404);
    const old = d.data(),
      on = b.published === true;
    if (!can(staff, "content:publish", old.division)) return bad("You cannot publish for this division.", 403);
    const problem = on && workProblem(old);
    if (problem) return bad(problem);
    await d.ref.set(
      {
        published: on,
        ...(on ? { slug: await addressOf(coll, d.id, old.title, old) } : {}),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: staff.uid,
      },
      { merge: true }
    );
    refreshPublicSite();
    await audit(staff, "content.publish", { type, id: d.id, label: old.title || null }, { published: on });
    return json({ ok: true, id: d.id });
  }
  let old = null;
  if (b?.id) {
    const d = await coll.doc(String(b.id)).get();
    if (!d.exists) return bad("Not found", 404);
    old = d.data();
    if (!can(staff, "content:edit", old.division)) return bad("Not permitted for this division", 403);
  }
  let data;
  try {
    data = clean(schema, b?.data || {});
  } catch (e) {
    return bad(e.message);
  }
  if (!can(staff, "content:edit", data.division)) return bad("Not permitted for this division", 403);
  if (data.published && !can(staff, "content:publish", data.division)) data.published = false; // editors save drafts only
  if (type === "portfolio") {
    if (!(await getServices(data.division)).some((s) => s.slug === data.service)) data.service = "";
    const problem = data.published && workProblem(data);
    if (problem) return bad(problem);
    data.slug = await addressOf(coll, b.id || "", data.title, old);
  } else if ("slug" in data) data.slug = slugify(data.slug || data.title);
  if ("date" in data && !data.date) data.date = Date.now();
  if (b.id) {
    await coll
      .doc(String(b.id))
      .set({ ...data, updatedAt: FieldValue.serverTimestamp(), updatedBy: staff.uid }, { merge: true });
    refreshPublicSite();
    await audit(staff, "content.update", { type, id: b.id, label: data.title || null }, { published: data.published });
    return json({ ok: true, id: b.id, publishedForced: b.data?.published === true && !data.published });
  }
  const ref = await coll.add({ ...data, createdAt: FieldValue.serverTimestamp(), createdBy: staff.uid });
  refreshPublicSite();
  await audit(staff, "content.create", { type, id: ref.id, label: data.title || null }, { published: data.published });
  return json({ ok: true, id: ref.id, publishedForced: b.data?.published === true && !data.published });
}
