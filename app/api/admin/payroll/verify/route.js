import { json, bad, readJson, staffGuard } from "@/lib/api";
import { resolveAccount, paystackReady } from "@/lib/payroll";

export async function POST(req) {
  const g = await staffGuard("payroll:prepare");
  if (g.error) return g.error;
  if (!paystackReady()) return bad("Account checking needs the Paystack key.", 503);
  const b = await readJson(req);
  if (!/^\d{10}$/.test(String(b?.accountNumber || "")) || !b?.bankCode)
    return bad("Enter a 10-digit account number and choose the bank.");
  try {
    return json({ accountName: await resolveAccount(b.accountNumber, b.bankCode) });
  } catch (e) {
    return bad(e.message, 502);
  }
}
