import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { audit } from "@/lib/audit";
import { refreshPublicSite } from "@/lib/site-cache";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";

// Who may change what. Money and policy settings are business settings; switches and sign-in rules are technical.
const BUSINESS = [
  "quoteTier1Limit",
  "spendLimits",
  "allowSelfApproval",
  "donationsEnabled",
  "vatRate",
  "vatNumber",
  "depositPercent",
  "bankDetails",
  "leaveTypes",
  "payments",
];
const TECHNICAL = ["modules", "require2fa"];

const win = z.tuple([z.number().int().min(0).max(1440), z.number().int().min(0).max(1440)]).nullable();
const schema = z.object({
  phones: z.array(z.string().max(30)).max(6),
  email: z.string().email(),
  address: z.string().max(300),
  whatsapp: z.string().max(30).optional(),
  hoursText: z.array(z.string().max(100)).max(6),
  schedule: z.object({ 0: win, 1: win, 2: win, 3: win, 4: win, 5: win, 6: win }),
  notifyEmails: z.array(z.string().email()).max(10),
  divisionEmails: z.record(z.string(), z.string().email()).default({}),
  quoteTier1Limit: z.number().min(0).max(1e12),
  spendLimits: z
    .object({
      eitherDirectorUpTo: z.number().min(0).max(1e12),
      cfoUpTo: z.number().min(0).max(1e12),
      staffUpTo: z.number().min(0).max(1e12).default(0),
    })
    .refine((l) => l.cfoUpTo >= l.eitherDirectorUpTo && l.eitherDirectorUpTo >= l.staffUpTo)
    .optional(),
  allowSelfApproval: z.boolean(),
  donationsEnabled: z.boolean(),
  responseTargetMinutes: z.number().int().min(5).max(1440),
  warnAfterMinutes: z.number().int().min(1).max(1440),
  social: z.record(z.string(), z.string().max(200)).default({}),
  modules: z
    .object({
      tasks: z.boolean(),
      targets: z.boolean(),
      reports: z.boolean(),
      marketing: z.boolean(),
      expenses: z.boolean(),
      inventory: z.boolean(),
      people: z.boolean(),
      recruitment: z.boolean(),
      finance: z.boolean(),
      payroll: z.boolean(),
    })
    .partial()
    .optional(),
  require2fa: z.enum(["off", "executives", "all"]).optional(),
  vatRate: z.number().min(0).max(100).optional(),
  vatNumber: z.string().max(40).optional(),
  depositPercent: z.number().min(1).max(100).nullable().optional(),
  bankDetails: z
    .array(z.object({ bank: z.string().max(60), accountName: z.string().max(100), accountNumber: z.string().max(20) }))
    .max(5)
    .optional(),
  payments: z
    .object({
      methods: z.object({
        transfer: z.boolean(),
        ussd: z.boolean(),
        card: z.boolean(),
        account: z.boolean().optional(),
        bank: z.boolean().optional(),
        googlePay: z.boolean().optional(),
      }),
      useSubaccounts: z.boolean(),
      feeBearer: z.enum(["account", "subaccount"]),
      subaccounts: z.record(z.string(), z.string().regex(/^(ACCT_[A-Za-z0-9]+)?$/)).default({}),
    })
    .optional(),
  leaveTypes: z
    .array(
      z.object({
        id: z.string().min(1).max(30),
        label: z.string().min(2).max(60),
        daysPerYear: z.number().min(0).max(366).nullable(),
      })
    )
    .max(12)
    .optional(),
});
export async function POST(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const tech = can(g.staff, "settings:edit"),
    biz = can(g.staff, "settings:business");
  if (!tech && !biz) return bad("Not permitted.", 403);
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the settings: " + p.error.issues.map((i) => i.path.join(".")).join(", "));
  const cur = await getSettings();
  // An older phone app does not send the newer switches: keep them as they are rather than turning them off.
  if (p.data.payments)
    for (const k of ["account", "bank", "googlePay"]) p.data.payments.methods[k] ??= !!cur.payments?.methods?.[k];
  // Only fields that actually change are checked, so one form can serve both sides.
  const same = (k) => JSON.stringify(cur[k] ?? null) === JSON.stringify(p.data[k] ?? null);
  const changed = Object.keys(p.data).filter((k) => !same(k));
  const blocked = changed.filter((k) => (BUSINESS.includes(k) ? !biz : TECHNICAL.includes(k) ? !tech : false));
  if (blocked.length)
    return bad(
      `You cannot change: ${blocked.join(", ")}. ${biz ? "" : "Business settings (bank details, VAT, deposits, approvals, payments) are for the CEO or CFO."}`.trim(),
      403
    );
  const patch = Object.fromEntries(changed.map((k) => [k, p.data[k]]));
  await db()
    .collection("settings")
    .doc("main")
    .set({ ...patch, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  refreshPublicSite("settings");
  await audit(g.staff, "settings.update", { id: "main" }, { changed });
  return json({ ok: true });
}
