import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { DIVISION_CODES, JOB_TYPES, APP_STAGES } from "@/lib/constants";
import { slugify } from "@/lib/format";
import { audit } from "@/lib/audit";
import { refreshPublicSite } from "@/lib/site-cache";

const job = z.object({
  title: z.string().min(3).max(120),
  division: z.string().refine((d) => d in DIVISION_CODES),
  type: z.enum(JOB_TYPES),
  location: z.string().max(80).optional().default(""),
  summary: z.string().max(300).optional().default(""),
  description: z.string().max(8000).optional().default(""),
  requirements: z.string().max(8000).optional().default(""),
  closingDate: z.string().max(10).optional().nullable(),
  published: z.boolean().default(false),
});

export async function POST(req) {
  const g = await staffGuard("hr:recruitment");
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email,
    b = await readJson(req);

  if (b?.action === "job.save") {
    const p = job.safeParse(b.job);
    if (!p.success) return bad("Check the job details.");
    const data = { ...p.data, closingDate: p.data.closingDate || null, updatedAt: FieldValue.serverTimestamp() };
    if (b.id) {
      const d = await db().collection("jobs").doc(b.id).get();
      if (!d.exists) return bad("Job not found", 404);
      await d.ref.update(data);
      refreshPublicSite();
      await audit(me, "job.update", { id: b.id, label: p.data.title });
      return json({ ok: true, id: b.id });
    }
    let slug = slugify(p.data.title),
      n = 1;
    while ((await db().collection("jobs").where("slug", "==", slug).limit(1).get()).size)
      slug = `${slugify(p.data.title)}-${++n}`;
    const r = await db()
      .collection("jobs")
      .add({ ...data, slug, createdAt: FieldValue.serverTimestamp(), createdBy: who });
    refreshPublicSite();
    await audit(me, "job.create", { id: r.id, label: p.data.title });
    return json({ ok: true, id: r.id });
  }
  if (b?.action === "job.delete") {
    const d = await db()
      .collection("jobs")
      .doc(String(b.id || ""))
      .get();
    if (!d.exists) return bad("Not found", 404);
    await d.ref.delete();
    refreshPublicSite();
    await audit(me, "job.delete", { id: d.id });
    return json({ ok: true });
  }
  const a = await db()
    .collection("applications")
    .doc(String(b?.id || ""))
    .get();
  if (!a.exists) return bad("Application not found", 404);
  if (b.action === "app.stage") {
    if (!(b.stage in APP_STAGES)) return bad("Invalid stage");
    await a.ref.update({ stage: b.stage, history: FieldValue.arrayUnion({ at: Date.now(), by: who, to: b.stage }) });
    await audit(me, "application.stage", { id: a.id, label: a.data().name || null }, { to: b.stage });
    return json({ ok: true });
  }
  if (b.action === "app.note") {
    const note = String(b.note || "")
      .trim()
      .slice(0, 1000);
    if (!note) return bad("Write a note first.");
    await a.ref.update({ notes: FieldValue.arrayUnion({ at: Date.now(), by: who, text: note }) });
    await audit(me, "application.note", { id: a.id });
    return json({ ok: true });
  }
  if (b.action === "app.delete") {
    await a.ref.delete();
    await audit(me, "application.delete", { id: a.id });
    return json({ ok: true });
  }
  return bad("Unknown action");
}
