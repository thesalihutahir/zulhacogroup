import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { balance } from "@/lib/core/leave.js";
import LeaveView from "@/components/admin/people/LeaveView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leave" };
export default async function Leave() {
  const me = await requireStaff();
  const settings = await getSettings();
  if (!moduleOn(settings, "people")) redirect("/admin");
  const canApprove = can(me, "hr:leave_approve"),
    vis = visibleDivisions(me, "hr:leave_approve");
  const [own, all] = await Promise.all([
    db().collection("leave").where("uid", "==", me.uid).limit(200).get(),
    canApprove ? db().collection("leave").limit(500).get() : Promise.resolve({ docs: [] }),
  ]);
  const mine = own.docs.map(snap).sort((a, b) => b.start.localeCompare(a.start));
  const team = all.docs
    .map(snap)
    .filter(
      (l) =>
        l.uid !== me.uid &&
        (!vis || (l.divisions || []).some((d) => vis.includes(d)) || (!(l.divisions || []).length && vis === null))
    )
    .sort((a, b) => b.start.localeCompare(a.start));
  const year = new Date().getFullYear();
  const balances = (settings.leaveTypes || []).map((t) => ({
    id: t.id,
    label: t.label,
    total: t.daysPerYear,
    left: balance(t, mine, year),
  }));
  const calendar = [...mine, ...team]
    .filter((l) => l.status === "approved")
    .flatMap((l) => {
      const out = [];
      let d = new Date(`${l.start}T12:00:00Z`);
      const e = new Date(`${l.end}T12:00:00Z`);
      for (let i = 0; d <= e && i < 92; i++, d = new Date(d.getTime() + 86400000))
        out.push({
          id: `${l.id}-${i}`,
          date: d.toISOString().slice(0, 10),
          label: `${l.name}: ${l.typeLabel}`,
          href: "/admin/leave",
          tone: "success",
          badge: "Leave",
          kind: "leave",
        });
      return out;
    });
  const row = (l) => ({
    id: l.id,
    name: l.name,
    typeLabel: l.typeLabel,
    start: l.start,
    end: l.end,
    days: l.days,
    status: l.status,
  });
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Leave</h1>
        <p className="text-muted">Request time off and see who is away.</p>
      </div>
      <LeaveView
        mine={mine.map(row)}
        team={team.map(row)}
        types={(settings.leaveTypes || []).map((t) => ({ id: t.id, label: t.label }))}
        balances={balances}
        canApprove={canApprove}
        calendar={calendar}
      />
    </div>
  );
}
