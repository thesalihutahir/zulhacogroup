import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import ExpensesView from "@/components/admin/finance/ExpensesView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Expenses" };
export default async function Expenses() {
  const staff = await requireStaff("finance:expenses_submit");
  if (!moduleOn(await getSettings(), "expenses")) redirect("/admin");
  const approver = can(staff, "finance:expenses_approve"),
    all = (await db().collection("expenses").orderBy("createdAt", "desc").limit(300).get()).docs.map(snap);
  const vis = visibleDivisions(staff, "finance:ledger_view");
  const rows = all
    .filter(
      (e) =>
        approver ||
        e.submittedBy === staff.uid ||
        (vis && vis.includes(e.division)) ||
        (vis === null && can(staff, "finance:ledger_view"))
    )
    .map((e) => ({
      id: e.id,
      description: e.description,
      category: e.category,
      vendor: e.vendor || "",
      division: e.division,
      divisionLabel: divisions.find((d) => d.slug === e.division)?.name || "Group",
      amount: e.amount,
      status: e.status,
      submittedBy: e.submittedBy,
      submittedByName: e.submittedByName,
      createdMs: e.createdMs,
    }));
  const sub = visibleDivisions(staff, "finance:expenses_submit");
  const opts = [
    ...divisions.filter((d) => !sub || sub.includes(d.slug)).map((d) => ({ slug: d.slug, name: d.name })),
    ...(sub === null ? [{ slug: "group", name: "Group (head office)" }] : []),
  ];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.5rem] !font-semibold !tracking-[-0.02em]">Expenses</h1>
        <p className="text-muted">Request spending, get it approved, and record when it is paid.</p>
      </div>
      <ExpensesView
        rows={rows}
        divisions={opts}
        me={staff.uid}
        canApprove={approver}
        canPay={approver || can(staff, "payments:record")}
      />
    </div>
  );
}
