import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { loadPayrollConfig, paystackReady } from "@/lib/payroll";
import RunView from "@/components/admin/payroll/RunView";
import { Icon } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pay run" };
export default async function RunPage({ params }) {
  const staff = await requireStaff();
  if (!moduleOn(await getSettings(), "payroll")) redirect("/admin");
  if (!(
    can(staff, "payroll:view_all") ||
    can(staff, "payroll:prepare") ||
    can(staff, "payroll:approve") ||
    can(staff, "payroll:disburse")
  ))
    redirect("/admin?denied=1");
  const d = await db()
    .collection("payrollRuns")
    .doc((await params).id)
    .get();
  if (!d.exists) notFound();
  const run = snap(d),
    config = await loadPayrollConfig(),
    canPrepare = can(staff, "payroll:prepare");
  const slim = {
    id: run.id,
    label: run.label,
    status: run.status,
    totals: run.totals,
    createdBy: run.createdBy,
    createdByUid: run.createdByUid,
    approvals: (run.approvals || []).map((a) => ({ uid: a.uid, name: a.name })),
    lines: run.lines.map((l) => ({
      uid: l.uid,
      name: l.name,
      division: l.division,
      basic: l.basic,
      allowances: l.allowances,
      adjustments: l.adjustments,
      calc: l.calc,
      bank:
        canPrepare || can(staff, "payroll:disburse")
          ? l.bank
          : l.bank
            ? { bankName: l.bank.bankName, accountNumber: l.bank.accountNumber }
            : null,
      payStatus: l.payStatus,
      error: l.error || null,
    })),
  };
  return (
    <div className="space-y-5">
      <div>
        <Link href="/admin/payroll" className="mb-2 inline-flex items-center gap-1 text-sm no-underline">
          <Icon name="left" size={14} />
          Payroll
        </Link>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">{run.label}</h1>
      </div>
      <RunView
        run={slim}
        canPrepare={canPrepare}
        canApprove={can(staff, "payroll:approve")}
        canDisburse={can(staff, "payroll:disburse")}
        required={Number(config.approvalsRequired) || 2}
        paystack={paystackReady()}
        meUid={staff.uid}
      />
    </div>
  );
}
