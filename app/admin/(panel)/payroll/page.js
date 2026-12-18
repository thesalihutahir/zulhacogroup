import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { listStaff } from "@/lib/queries";
import { loadPayrollConfig, paystackReady } from "@/lib/payroll";
import PayrollHome from "@/components/admin/payroll/PayrollHome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payroll" };
export default async function Payroll() {
  const staff = await requireStaff();
  if (!moduleOn(await getSettings(), "payroll")) redirect("/admin");
  const canPrepare = can(staff, "payroll:prepare"),
    canApprove = can(staff, "payroll:approve");
  if (!(canPrepare || canApprove || can(staff, "payroll:view_all") || can(staff, "payroll:disburse")))
    redirect("/admin?denied=1");
  const [rs, st, ps, config] = await Promise.all([
    db().collection("payrollRuns").orderBy("createdAt", "desc").limit(60).get(),
    canPrepare ? listStaff() : Promise.resolve([]),
    canPrepare ? db().collection("payrollProfiles").limit(500).get() : Promise.resolve({ docs: [] }),
    loadPayrollConfig(),
  ]);
  const runs = rs.docs
    .map(snap)
    .map((r) => ({
      id: r.id,
      label: r.label,
      status: r.status,
      count: r.lines.length,
      gross: r.totals.gross,
      net: r.totals.net,
    }));
  const prof = Object.fromEntries(
    ps.docs
      .map(snap)
      .map((p) => [
        p.id,
        {
          basic: p.basic,
          allowances: p.allowances || [],
          active: p.active !== false,
          costDivision: p.costDivision || "",
          bank: p.bank || null,
        },
      ])
  );
  const people = st
    .filter((u) => u.active !== false)
    .map((u) => ({ uid: u.uid, name: u.name || u.email, email: u.email, profile: prof[u.uid] || null }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-3xl">Payroll</h1>
        <p className="text-muted">Prepare, approve and pay salaries. Every step is recorded.</p>
      </div>
      <PayrollHome
        runs={runs}
        staff={people}
        config={{
          deductions: config.deductions || [],
          taxBands: config.taxBands || [],
          taxLabel: config.taxLabel,
          approvalsRequired: config.approvalsRequired || 2,
        }}
        canPrepare={canPrepare}
        canApprove={canApprove}
        divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
        paystack={paystackReady()}
      />
    </div>
  );
}
