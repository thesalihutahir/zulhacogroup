import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { DIVISION_CODES } from "@/lib/constants";
import { audit } from "@/lib/audit";
import { normalizeStaff, isSystemAccount } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import { paystackReady } from "@/lib/payroll";
import { nameCheck } from "@/lib/transfers";

const schema = z.object({
  uid: z.string().min(5).max(80),
  basic: z.number().min(0).max(1e10),
  allowances: z
    .array(z.object({ label: z.string().min(1).max(60), amount: z.number().min(0).max(1e10) }))
    .max(12)
    .default([]),
  active: z.boolean().default(true),
  costDivision: z
    .string()
    .refine((d) => d in DIVISION_CODES)
    .optional()
    .nullable(),
  bank: z
    .object({
      bankCode: z.string().max(10),
      bankName: z.string().max(80),
      accountNumber: z.string().regex(/^\d{10}$/, "Account numbers have 10 digits"),
      accountName: z.string().max(120).optional().default(""),
    })
    .nullable()
    .optional(),
});
export async function POST(req) {
  const g = await staffGuard("payroll:prepare");
  if (g.error) return g.error;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad(p.error.issues[0]?.message || "Check the profile details.");
  const sd = await db().collection("staff").doc(p.data.uid).get();
  if (!sd.exists) return bad("That person has no staff account.");
  if (isSystemAccount(normalizeStaff(p.data.uid, sd.data(), protectedUid())))
    return bad("The Super Admin is a technical account, not an employee, and cannot be put on payroll.", 403);
  const ref = db().collection("payrollProfiles").doc(p.data.uid),
    old = await ref.get();
  const oldAcc = old.exists ? old.data().bank?.accountNumber : null,
    newAcc = p.data.bank?.accountNumber;
  // The name on the account comes from the bank, never from the person typing.
  let bank = p.data.bank || null;
  if (bank) {
    bank = { ...bank, confirmed: false };
    if (paystackReady())
      try {
        bank = { ...bank, accountName: await nameCheck(bank), confirmed: true };
      } catch (e) {
        return bad(e.message);
      }
  }
  await ref.set(
    {
      ...p.data,
      bank,
      costDivision: p.data.costDivision || null,
      updatedBy: g.staff.name || g.staff.email,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
  await audit(
    g.staff,
    "payroll.profile",
    { id: p.data.uid },
    { bankChanged: !!(oldAcc && newAcc && oldAcc !== newAcc), newLast4: newAcc ? newAcc.slice(-4) : null }
  );
  return json({ ok: true, message: bank?.confirmed ? `Saved. The account belongs to ${bank.accountName}.` : "Saved." });
}
