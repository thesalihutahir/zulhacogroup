import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { can } from "@/lib/rbac";
import { isSystemAccount } from "@/lib/core/roles.js";
import { ADMIN_NAV, HUBS, hubOf } from "@/lib/nav";
import { PageHeader, TileGrid } from "@/components/ui/app";
import { EmptyState } from "@/components/ui/core";

export const dynamic = "force-dynamic";

const INTRO = {
  work: "Requests, orders, tasks, customers, stock and division performance.",
  money: "Finance, invoices, online payments, expenses, budgets and the ledger.",
  people: "Staff, leave, payroll and recruitment.",
  website: "What the public site shows, and marketing.",
  aid: "Donations and Aid funds.",
  company: "Governance, privacy, accounts, roles, settings and system health.",
};

export async function generateMetadata({ params }) {
  const { hub } = await params;
  return { title: HUBS.find((h) => h.id === hub)?.label || "Admin" };
}

/** Hub home: the pages of one hub as icon tiles, filtered by what this person may open. */
export default async function HubPage({ params }) {
  const { hub } = await params;
  const h = HUBS.find((x) => x.id === hub && x.id !== "today");
  if (!h) notFound();
  const [staff, settings] = await Promise.all([requireStaff(), getSettings()]);
  const modules = settings.modules || {};
  const system = isSystemAccount(staff);
  const items = ADMIN_NAV.filter(
    (i) =>
      hubOf(i) === hub &&
      (!i.cap || [].concat(i.cap).some((c) => can(staff, c))) &&
      (!i.module || modules[i.module] !== false) &&
      !(i.employee && system)
  );
  return (
    <div>
      <PageHeader title={h.label} sub={INTRO[hub]} />
      {items.length ? (
        <TileGrid items={items.map((i) => ({ href: i.href, label: i.label, icon: i.icon }))} />
      ) : (
        <EmptyState icon="lock" title="Nothing here for your role">
          Ask a Super Admin or the CEO if you need access.
        </EmptyState>
      )}
    </div>
  );
}
