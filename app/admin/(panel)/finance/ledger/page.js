import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { lastMonths, monthLabel } from "@/lib/kpis";
import LedgerView from "@/components/admin/finance/LedgerView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ledger" };
export default async function Ledger() {
  const staff = await requireStaff("finance:ledger_view");
  const settings = await getSettings();
  if (!moduleOn(settings, "finance")) redirect("/admin");
  const vis = visibleDivisions(staff, "finance:ledger_view");
  const js = (await db().collection("journals").orderBy("createdAt", "desc").limit(200).get()).docs
    .map(snap)
    .filter((j) => !vis || j.lines.some((l) => !l.division || vis.includes(l.division)));
  const journals = js.map((j) => ({
    id: j.id,
    date: j.date,
    memo: j.memo,
    source: j.source || null,
    total: j.total,
    by: j.by || "",
    reversed: !!j.reversed,
    lines: j.lines,
  }));
  const months = lastMonths(18).map((m) => ({ value: m, label: monthLabel(m) }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Ledger</h1>
        <p className="text-muted">
          Every invoice, payment, expense and donation is posted here automatically, with a balanced double entry.
        </p>
      </div>
      <LedgerView
        journals={journals}
        divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
        canPost={can(staff, "finance:journals_post")}
        canClose={can(staff, "finance:periods_close")}
        lockedThrough={settings.ledgerLockedThrough || ""}
        months={months}
      />
    </div>
  );
}
