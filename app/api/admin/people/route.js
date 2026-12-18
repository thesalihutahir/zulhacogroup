import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { audit } from "@/lib/audit";

const schema = z.object({
  uid: z.string().min(5).max(80),
  profile: z.object({
    phone: z.string().max(30).optional().default(""),
    employmentDate: z.string().max(10).optional().nullable(),
    employmentType: z
      .enum(["full-time", "part-time", "contract", "intern", "volunteer"])
      .optional()
      .default("full-time"),
    managerUid: z.string().max(80).optional().nullable(),
    emergencyName: z.string().max(120).optional().default(""),
    emergencyPhone: z.string().max(30).optional().default(""),
    notes: z.string().max(1000).optional().default(""),
  }),
});
export async function POST(req) {
  const g = await staffGuard("hr:staff_edit");
  if (g.error) return g.error;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the staff details.");
  // a division-scoped HR person may only edit people in their own division(s)
  const t = await db().collection("staff").doc(p.data.uid).get(),
    divs = [...new Set(((t.exists ? t.data().assignments : []) || []).flatMap((a) => a.divisions || []))];
  const ok = divs.length
    ? divs.some((d) => can(g.staff, "hr:staff_edit", d === "*" ? null : d))
    : can(g.staff, "hr:staff_edit");
  if (!ok) return bad("You cannot edit this person.", 403);
  await db()
    .collection("hr_profiles")
    .doc(p.data.uid)
    .set(
      { ...p.data.profile, updatedBy: g.staff.name || g.staff.email, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
  await audit(g.staff, "hr.profile.update", { id: p.data.uid });
  return json({ ok: true });
}
