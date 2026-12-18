import { db, snap } from "@/lib/firebase-admin";
import { staffGuard, bad } from "@/lib/api";
import { can } from "@/lib/rbac";
import { csvEscape } from "@/lib/core/payroll.js";
import { audit } from "@/lib/audit";

// Bank bulk-upload file for an approved run.
export async function GET(req, { params }) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  if (!can(g.staff, "payroll:disburse") && !can(g.staff, "payroll:approve")) return bad("Not permitted", 403);
  const d = await db()
    .collection("payrollRuns")
    .doc((await params).id)
    .get();
  if (!d.exists) return bad("Not found", 404);
  const run = snap(d);
  if (!["approved", "paying", "paid"].includes(run.status))
    return bad("The bank file is available once the run is approved.", 409);
  const rows = [
    ["Name", "Bank", "Bank code", "Account number", "Amount (NGN)", "Narration"],
    ...run.lines
      .filter((l) => l.calc.net > 0)
      .map((l) => [
        l.name,
        l.bank?.bankName || "",
        l.bank?.bankCode || "",
        l.bank?.accountNumber || "",
        (l.calc.net / 100).toFixed(2),
        `Salary ${run.label}`,
      ]),
  ];
  await audit(g.staff, "payroll.csv", { id: run.id });
  return new Response(rows.map((r) => r.map(csvEscape).join(",")).join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="payroll-${run.id}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
