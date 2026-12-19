import { db, FieldValue, snap, bucket } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { REGISTERS, mayUseRegister, cleanEntry } from "@/lib/core/registers.js";
import { audit } from "@/lib/audit";

// The company registers. Statutory registers are never deleted: an entry that ends gets an end date, and every
// change keeps the earlier version in its history.
export async function POST(req) {
  const b = await readJson(req);
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email,
    kind = String(b?.kind || ""),
    reg = REGISTERS[kind];
  if (!reg) return bad("Unknown register.");
  if (!mayUseRegister(me, kind, can))
    return bad(
      reg.who === "directors"
        ? "Only the company's directors can see this register."
        : "You cannot keep this register.",
      403
    );
  const col = db().collection("registers");

  if (b.action === "save") {
    const c = cleanEntry(kind, b.entry);
    if (!c.ok) return bad(c.reason);
    if (b.id) {
      const d = await col.doc(String(b.id)).get();
      if (!d.exists || d.data().kind !== kind) return bad("Not found", 404);
      const before = Object.fromEntries(reg.fields.map((fd) => [fd.key, d.data()[fd.key] ?? ""]));
      await d.ref.update({
        ...c.data,
        updatedBy: who,
        updatedAt: FieldValue.serverTimestamp(),
        history: FieldValue.arrayUnion({ at: Date.now(), by: who, before }),
      });
      await audit(me, "register.update", { id: d.id, label: `${reg.label}: ${c.data[reg.title] || ""}` });
      return json({ ok: true, id: d.id });
    }
    const r = await col.add({
      kind,
      ...c.data,
      createdBy: who,
      createdAt: FieldValue.serverTimestamp(),
      createdMs: Date.now(),
      history: [],
    });
    await audit(me, "register.create", { id: r.id, label: `${reg.label}: ${c.data[reg.title] || ""}` });
    return json({ ok: true, id: r.id });
  }
  if (b.action === "delete") {
    if (reg.statutory) return bad("Entries in a statutory register are kept. Add an end date instead.");
    const d = await col.doc(String(b.id || "")).get();
    if (!d.exists || d.data().kind !== kind) return bad("Not found", 404);
    await d.ref.delete();
    await audit(me, "register.delete", { id: d.id, label: `${reg.label}: ${d.data()[reg.title] || ""}` });
    return json({ ok: true });
  }
  if (b.action === "attach") {
    const d = await col.doc(String(b.id || "")).get();
    if (!d.exists || d.data().kind !== kind) return bad("Not found", 404);
    if (!String(b.path || "").startsWith(`staff/${me.uid}/`)) return bad("Upload the file first.");
    const [exists] = await bucket().file(b.path).exists();
    if (!exists) return bad("File not found");
    const f = await db()
      .collection("files")
      .add({
        kind: "record",
        scope: kind,
        requestId: d.id,
        ref: snap(d)[reg.title] || reg.label,
        path: b.path,
        name: String(b.name || "document").slice(0, 200),
        status: "clean",
        visibility: "internal",
        source: "staff",
        uploadedBy: me.uid,
        createdAt: FieldValue.serverTimestamp(),
      });
    await audit(me, "register.attach", { id: d.id, label: reg.label });
    return json({ ok: true, id: f.id });
  }
  return bad("Unknown action");
}
