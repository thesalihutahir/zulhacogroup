import { db } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { audit } from "@/lib/audit";

// Staff dismiss a call-back request (spam, duplicate, already handled). Recording it as a request is done by
// /api/admin/requests/new with leadId, which also removes it. Either way the phone number is not kept here.
export async function POST(req) {
  const b = await readJson(req);
  const d = await db()
    .collection("leads")
    .doc(String(b?.id || ""))
    .get();
  if (!d.exists) return bad("This call-back request is no longer open.", 404);
  const division = d.data().division === "group" ? null : d.data().division;
  const g = await staffGuard("requests:create", division);
  if (g.error) return g.error;
  if (b.action !== "dismiss") return bad("Unknown action");
  await d.ref.delete();
  await audit(
    g.staff,
    "lead.dismissed",
    { id: d.id },
    { division: d.data().division, reason: String(b.reason || "").slice(0, 200) || null }
  );
  return json({ ok: true });
}
