import { requireStaff } from "@/lib/session";
import { lensesFor, loadDashData } from "@/lib/dash";
import {
  DashNotes,
  GroupDash,
  FinanceDash,
  DivisionDash,
  QueueDash,
  MyWorkDash,
  SystemDash,
} from "@/components/dashboards/dashboards";
import LensTabs from "@/components/dashboards/LensTabs";
import { Button } from "@/components/ui/core";
import { can } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }) {
  const staff = await requireStaff();
  const q = await searchParams;
  const lenses = lensesFor(staff);
  const current = lenses.find((l) => l.id === q?.view)?.id || lenses[0].id;
  const data = await loadDashData(staff, current);
  const hour = new Date(Date.now() + 3600000).getUTCHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return (
    <div className="space-y-6">
      {q?.denied && (
        <p className="rounded-2xl bg-warning-bg p-3 text-warning-fg">You do not have access to that page.</p>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4 animate-fade-up">
        <div>
          <p className="kicker !mb-1">
            {new Date(Date.now() + 3600000).toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: "UTC",
            })}
          </p>
          <h1 className="!text-[clamp(1.6rem,4vw,2.4rem)]">
            {hello}, {(staff.name || "").split(" ")[0] || "there"}.
          </h1>
        </div>
        {can(staff, "requests:create") && (
          <Button href="/admin/requests/new" icon="plus" size="sm">
            New request
          </Button>
        )}
      </div>
      <LensTabs lenses={lenses} current={current} />
      <DashNotes notes={data.notes} />
      <div key={current} className="animate-fade-up">
        {current === "group" && <GroupDash data={data} />}
        {current === "finance" && <FinanceDash data={data} />}
        {current.startsWith("division:") && <DivisionDash data={data} slug={current.split(":")[1]} />}
        {current === "queue" && <QueueDash data={data} staff={staff} />}
        {current === "system" && <SystemDash data={data} />}
        {current === "mywork" && <MyWorkDash data={data} staff={staff} />}
      </div>
    </div>
  );
}
