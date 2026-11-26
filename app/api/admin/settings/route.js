import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { audit } from "@/lib/audit";

const win = z.tuple([z.number().int().min(0).max(1440), z.number().int().min(0).max(1440)]).nullable();
const schema = z.object({
  phones: z.array(z.string().max(30)).max(6), email: z.string().email(), address: z.string().max(300), whatsapp: z.string().max(30).optional(),
  hoursText: z.array(z.string().max(100)).max(6), schedule: z.object({ 0: win, 1: win, 2: win, 3: win, 4: win, 5: win, 6: win }),
  notifyEmails: z.array(z.string().email()).max(10), divisionEmails: z.record(z.string().email()).default({}),
  quoteThreshold: z.number().min(0).max(1e10), allowSelfApproval: z.boolean(), donationsEnabled: z.boolean(),
  responseTargetMinutes: z.number().int().min(5).max(1440), warnAfterMinutes: z.number().int().min(1).max(1440),
  social: z.record(z.string().max(200)).default({}),
});
export async function POST(req) {
  const g = await staffGuard("settings:write");
  if (g.error) return g.error;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the settings: " + p.error.issues.map((i) => i.path.join(".")).join(", "));
  await db().collection("settings").doc("main").set({ ...p.data, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await audit(g.staff, "settings.update", { id: "main" }, { donationsEnabled: p.data.donationsEnabled, quoteThreshold: p.data.quoteThreshold });
  return json({ ok: true });
}
