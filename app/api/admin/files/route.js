import { bucket, db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, loadRequest } from "@/lib/api";
import { audit } from "@/lib/audit";

// Attach a staff-uploaded file (proof, deliverable, internal document) to a request.
export async function POST(req) {
  const b = await readJson(req);
  const r = await loadRequest(String(b?.requestId || ""));
  if (!r) return bad("Request not found", 404);
  const g = await staffGuard("requests:edit", r.division);
  if (g.error) return g.error;
  if (!String(b.path || "").startsWith(`staff/${g.staff.uid}/`)) return bad("Invalid file reference");
  const [exists] = await bucket().file(b.path).exists();
  if (!exists) return bad("File not found");
  const d = await db()
    .collection("files")
    .add({
      requestId: r.id,
      ref: r.ref,
      path: b.path,
      name: String(b.name || "file").slice(0, 200),
      status: "clean",
      source: "staff",
      visibility: b.visibility === "customer" ? "customer" : "internal",
      kind: b.kind === "proof" ? "proof" : "file",
      uploadedBy: g.staff.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
  await audit(g.staff, "file.attach", { id: d.id, ref: r.ref }, { visibility: b.visibility });
  return json({ ok: true, id: d.id });
}
