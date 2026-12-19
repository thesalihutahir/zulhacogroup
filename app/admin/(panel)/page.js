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
import { ArrangeMenu } from "@/components/dashboards/Arrange";
import { db } from "@/lib/firebase-admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };
const FIGURES_TITLE = {
  group: "Jobs and orders",
  division: "Jobs and orders",
  queue: "Jobs and orders",
  finance: "Money",
  mywork: "My work",
  system: "System",
};

export default async function Dashboard({ searchParams }) {
  const staff = await requireStaff();
  const q = await searchParams;
  const lenses = lensesFor(staff);
  const current = lenses.find((l) => l.id === q?.view)?.id || lenses[0].id;
  const [data, settings, mine] = await Promise.all([
    loadDashData(staff, current),
    getSettings(),
    db()
      .collection("staff")
      .doc(staff.uid)
      .get()
      .catch(() => null),
  ]);
  const layout = (mine?.exists && mine.data().homeLayout) || {};
  const figures = {
    id: `figures:${current}`,
    order: layout[`figures_${current.replace(/:/g, "_")}`] || null,
    title: FIGURES_TITLE[current.split(":")[0]] || "Jobs and orders",
  };
  const menu = (
    <ArrangeMenu
      order={layout.menu || null}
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
        {current === "group" && <GroupDash data={data} menu={menu} figures={figures} />}
        {current === "finance" && <FinanceDash data={data} menu={menu} figures={figures} />}
        {current.startsWith("division:") && (
          <DivisionDash data={data} menu={menu} figures={figures} slug={current.split(":")[1]} />
        )}
        {current === "queue" && <QueueDash data={data} menu={menu} figures={figures} staff={staff} />}
        {current === "system" && <SystemDash data={data} menu={menu} figures={figures} />}
        {current === "mywork" && <MyWorkDash data={data} menu={menu} figures={figures} staff={staff} />}
      </div>
    </div>
  );
}
