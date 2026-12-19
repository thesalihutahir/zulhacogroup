import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import ExpensesView from "@/components/admin/finance/ExpensesView";
import { spendStep, SPEND_STEP_TEXT } from "@/lib/core/approvals.js";

export const dynamic = "force-dynamic";
export const metadata = { title: "Expenses" };
export default async function Expenses() {
  const staff = await requireStaff("finance:expenses_submit");
  const settings = await getSettings();
  if (!moduleOn(settings, "expenses")) redirect("/admin");
  const directors = (await db().collection("staff").where("director", "==", true).get()).docs.filter(
    (d) => d.data().active !== false
  ).length;
  const approver = can(staff, "finance:expenses_approve") || staff.director === true,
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
      // Who must approve, by the spending limits (only once directors are set up).
      needs:
        e.status === "pending" && directors
          ? `${SPEND_STEP_TEXT[spendStep(e, settings.spendLimits)]}${
              (e.approvals || []).length ? ` Approved so far: ${e.approvals.map((a) => a.name).join(", ")}.` : ""
            }`
          : "",
    }));
  const sub = visibleDivisions(staff, "finance:expenses_submit");
  const opts = [
    ...divisions.filter((d) => !sub || sub.includes(d.slug)).map((d) => ({ slug: d.slug, name: d.name })),
    ...(sub === null ? [{ slug: "group", name: "Group (head office)" }] : []),
  ];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Expenses</h1>
        <p className="text-muted">Request spending, get it approved, and record when it is paid.</p>
      </div>
      <ExpensesView
        rows={rows}
        divisions={opts}
        me={staff.uid}
        canApprove={approver}
        canPay={can(staff, "finance:expenses_approve") || can(staff, "payments:record")}
      />
    </div>
  );
}
