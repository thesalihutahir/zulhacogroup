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
import { PageHeader } from "@/components/ui/app";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { navItemsFor } from "@/lib/nav";
import { isSystemAccount } from "@/lib/core/roles";
import QuickMenu from "@/components/dashboards/QuickMenu";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }) {
  const staff = await requireStaff();
  const q = await searchParams;
  const lenses = lensesFor(staff);
  const current = lenses.find((l) => l.id === q?.view)?.id || lenses[0].id;
  const [data, settings] = await Promise.all([loadDashData(staff, current), getSettings()]);
  const menu = (
    <QuickMenu
      items={navItemsFor(staff, settings.modules, { can, system: isSystemAccount(staff) })
        .filter((i) => i.href !== "/admin")
        .map(({ href, label, icon }) => ({ href, label, icon }))}
    />
  );
  const hour = new Date(Date.now() + 3600000).getUTCHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const date = new Date(Date.now() + 3600000).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return (
    <div>
      {q?.denied && (
        <p className="mb-4 rounded-card bg-warning-bg p-4 text-warning-fg">You do not have access to that page.</p>
      )}
      <PageHeader
        title={`${hello}, ${(staff.name || "").split(" ")[0] || "there"}`}
        sub={date}
        action={
          can(staff, "requests:create") && (
            <Button href="/admin/requests/new" icon="plus" size="sm">
              New request
            </Button>
          )
        }
      />
      <LensTabs lenses={lenses} current={current} />
      <DashNotes notes={data.notes} />
      <div className="space-y-4">
        {current === "group" && <GroupDash data={data} menu={menu} />}
        {current === "finance" && <FinanceDash data={data} menu={menu} />}
        {current.startsWith("division:") && <DivisionDash data={data} menu={menu} slug={current.split(":")[1]} />}
        {current === "queue" && <QueueDash data={data} menu={menu} staff={staff} />}
        {current === "system" && <SystemDash data={data} menu={menu} />}
        {current === "mywork" && <MyWorkDash data={data} menu={menu} staff={staff} />}
      </div>
    </div>
  );
}
