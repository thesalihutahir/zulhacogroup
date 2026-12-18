import { z } from "zod";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { nextNumber } from "@/lib/finance";
import { nextDue } from "@/lib/core/reminders.js";
import { audit } from "@/lib/audit";

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const res = z.object({
  title: z.string().min(3).max(160),
  type: z.enum(["board", "members", "written"]),
  date: iso,
  text: z.string().min(5).max(8000),
  status: z.enum(["draft", "passed", "rejected"]),
  signatories: z.string().max(400).optional().default(""),
  notes: z.string().max(1000).optional().default(""),
});
const filing = z.object({
  title: z.string().min(3).max(160),
  kind: z.string().max(60),
  dueDate: iso,
  recurring: z.enum(["none", "monthly", "quarterly", "annual"]).default("none"),
  notes: z.string().max(1000).optional().default(""),
});
const doc = z.object({
  title: z.string().min(3).max(160),
  kind: z.string().max(60),
  number: z.string().max(60).optional().default(""),
  issuer: z.string().max(120).optional().default(""),
  issuedOn: iso.optional().nullable().or(z.literal("")),
  expiresOn: iso.optional().nullable().or(z.literal("")),
  notes: z.string().max(1000).optional().default(""),
});

export async function POST(req) {
  const b = await readJson(req);
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email,
    { can } = await import("@/lib/rbac");
  const need = (cap) => (can(me, cap) ? null : bad("You do not have permission for this.", 403));

  // ---- Resolutions: drafts can change; once passed or rejected they are locked ----
  if (b?.action === "resolution.save") {
    const e = need("governance:resolutions");
    if (e) return e;
    const p = res.safeParse(b.res);
    if (!p.success) return bad("Check the resolution details.");
    if (b.id) {
      const d = await db().collection("resolutions").doc(b.id).get();
      if (!d.exists) return bad("Not found", 404);
      if (d.data().status !== "draft")
        return bad("A passed or rejected resolution is locked. Record a new resolution instead.");
      await d.ref.update({ ...p.data, updatedAt: FieldValue.serverTimestamp() });
      await audit(me, "resolution.update", { id: b.id, ref: d.data().number }, { status: p.data.status });
      return json({ ok: true });
    }
    const number = await nextNumber("RES"),
      r = await db()
        .collection("resolutions")
        .add({ ...p.data, number, createdBy: who, createdAt: FieldValue.serverTimestamp() });
    await audit(me, "resolution.create", { id: r.id, ref: number });
    return json({ ok: true, id: r.id });
  }
  if (b?.action === "resolution.delete") {
    const e = need("governance:resolutions");
    if (e) return e;
    const d = await db()
      .collection("resolutions")
      .doc(String(b.id || ""))
      .get();
    if (!d.exists) return bad("Not found", 404);
    if (d.data().status !== "draft") return bad("Only drafts can be deleted.");
    await d.ref.delete();
    await audit(me, "resolution.delete", { id: d.id });
    return json({ ok: true });
  }
  // ---- Filings and deadlines ----
  if (b?.action === "filing.save") {
    const e = need("governance:filings");
    if (e) return e;
    const p = filing.safeParse(b.filing);
    if (!p.success) return bad("Check the deadline details.");
    if (b.id) {
      await db()
        .collection("filings")
        .doc(b.id)
        .update({ ...p.data, reminded: [], updatedAt: FieldValue.serverTimestamp() });
      await audit(me, "filing.update", { id: b.id });
      return json({ ok: true });
    }
    const r = await db()
      .collection("filings")
      .add({ ...p.data, status: "open", reminded: [], createdBy: who, createdAt: FieldValue.serverTimestamp() });
    await audit(me, "filing.create", { id: r.id });
    return json({ ok: true, id: r.id });
  }
  if (b?.action === "filing.filed") {
    const e = need("governance:filings");
    if (e) return e;
    const d = await db()
      .collection("filings")
      .doc(String(b.id || ""))
      .get();
    if (!d.exists) return bad("Not found", 404);
    const f = snap(d);
    if (f.status === "filed") return bad("Already marked as filed.");
    await d.ref.update({
      status: "filed",
      filedOn: String(b.filedOn || "").slice(0, 10),
      reference: String(b.reference || "").slice(0, 100),
      filedBy: who,
    });
    const nd = nextDue(f.dueDate, f.recurring);
    if (nd)
      await db()
        .collection("filings")
        .add({
          title: f.title,
          kind: f.kind,
          dueDate: nd,
          recurring: f.recurring,
          notes: f.notes || "",
          status: "open",
          reminded: [],
          createdBy: "recurring",
          createdAt: FieldValue.serverTimestamp(),
        });
    await audit(me, "filing.filed", { id: f.id }, { next: nd });
    return json({ ok: true, message: nd ? `Marked as filed. The next one is due ${nd}.` : "Marked as filed." });
  }
  if (b?.action === "filing.delete") {
    const e = need("governance:filings");
    if (e) return e;
    await db()
      .collection("filings")
      .doc(String(b.id || ""))
      .delete();
    await audit(me, "filing.delete", { id: b.id });
    return json({ ok: true });
  }
  // ---- Company documents and licences ----
  if (b?.action === "doc.save") {
    const e = need("governance:filings");
    if (e) return e;
    const p = doc.safeParse(b.doc);
    if (!p.success) return bad("Check the document details.");
    const data = { ...p.data, issuedOn: p.data.issuedOn || null, expiresOn: p.data.expiresOn || null };
    if (b.id) {
      await db()
        .collection("companyDocs")
        .doc(b.id)
        .update({ ...data, reminded: [], updatedAt: FieldValue.serverTimestamp() });
      await audit(me, "companydoc.update", { id: b.id });
      return json({ ok: true, id: b.id });
    }
    const r = await db()
      .collection("companyDocs")
      .add({ ...data, reminded: [], createdBy: who, createdAt: FieldValue.serverTimestamp() });
    await audit(me, "companydoc.create", { id: r.id });
    return json({ ok: true, id: r.id });
  }
  if (b?.action === "doc.attach") {
    const e = need("governance:filings");
    if (e) return e;
    const d = await db()
      .collection("companyDocs")
      .doc(String(b.id || ""))
      .get();
    if (!d.exists) return bad("Not found", 404);
    if (!String(b.path || "").startsWith(`staff/${me.uid}/`)) return bad("Upload the file first.");
    await db()
      .collection("files")
      .add({
        kind: "document",
        requestId: d.id,
        ref: d.data().title,
        path: b.path,
        name: String(b.name || "document").slice(0, 200),
        status: "clean",
        visibility: "internal",
        source: "staff",
        uploadedBy: me.uid,
        createdAt: FieldValue.serverTimestamp(),
      });
    await audit(me, "companydoc.attach", { id: d.id });
    return json({ ok: true });
  }
  if (b?.action === "doc.delete") {
    const e = need("governance:filings");
    if (e) return e;
    await db()
      .collection("companyDocs")
      .doc(String(b.id || ""))
      .delete();
    await audit(me, "companydoc.delete", { id: b.id });
    return json({ ok: true });
  }
  return bad("Unknown action");
}
