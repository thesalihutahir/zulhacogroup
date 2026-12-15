import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { audit } from "@/lib/audit";
import { forget } from "@/lib/memo";

const win = z.tuple([z.number().int().min(0).max(1440), z.number().int().min(0).max(1440)]).nullable();
const schema = z.object({
  phones: z.array(z.string().max(30)).max(6), email: z.string().email(), address: z.string().max(300), whatsapp: z.string().max(30).optional(),
  hoursText: z.array(z.string().max(100)).max(6), schedule: z.object({ 0: win, 1: win, 2: win, 3: win, 4: win, 5: win, 6: win }),
  notifyEmails: z.array(z.string().email()).max(10), divisionEmails: z.record(z.string().email()).default({}),
  quoteTier1Limit: z.number().min(0).max(1e12), allowSelfApproval: z.boolean(), donationsEnabled: z.boolean(),
  responseTargetMinutes: z.number().int().min(5).max(1440), warnAfterMinutes: z.number().int().min(1).max(1440),
  social: z.record(z.string().max(200)).default({}),
  modules: z.object({ tasks: z.boolean(), targets: z.boolean(), reports: z.boolean(), marketing: z.boolean(), expenses: z.boolean(), inventory: z.boolean(), people: z.boolean(), recruitment: z.boolean(), finance: z.boolean(), payroll: z.boolean() }).partial().optional(),
  require2fa: z.enum(["off", "executives", "all"]).optional(),
  vatRate: z.number().min(0).max(100).optional(), vatNumber: z.string().max(40).optional(), depositPercent: z.number().min(1).max(100).nullable().optional(),
  bankDetails: z.array(z.object({ bank: z.string().max(60), accountName: z.string().max(100), accountNumber: z.string().max(20) })).max(5).optional(),
  leaveTypes: z.array(z.object({ id: z.string().min(1).max(30), label: z.string().min(2).max(60), daysPerYear: z.number().min(0).max(366).nullable() })).max(12).optional(),
});
export async function POST(req) {
  const g = await staffGuard("settings:edit");
  if (g.error) return g.error;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the settings: " + p.error.issues.map((i) => i.path.join(".")).join(", "));
  await db().collection("settings").doc("main").set({ ...p.data, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  forget("settings");
  await audit(g.staff, "settings.update", { id: "main" }, { donationsEnabled: p.data.donationsEnabled, quoteTier1Limit: p.data.quoteTier1Limit });
  return json({ ok: true });
}
