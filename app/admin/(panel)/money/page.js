import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { isSystemAccount } from "@/lib/core/roles.js";
import { getSettings } from "@/lib/settings";
import { navItemsFor } from "@/lib/nav";
import { loadNeeds } from "@/lib/needs";
import { loadTotals, loadMovements } from "@/lib/money-page";
import { naira } from "@/lib/format";
import PageHead from "@/components/shell/PageHead";
import { Badge, Button, Icon } from "@/components/ui/core";
import { Item, Items, Money } from "@/components/ui/rows";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Money" };

/** Money (approved 27 Dec 2026): the total first, then every money page. People who may not see the total get the rows. */
export default async function MoneyPage() {
  const staff = await requireStaff();
  const settings = await getSettings();
  const pages = navItemsFor(staff, settings.modules, { can, system: isSystemAccount(staff) }).filter(
    (i) => i.section === "money"
  );
  if (!pages.length) redirect("/admin?denied=1");
  const [totals, moves, needs] = await Promise.all([loadTotals(staff), loadMovements(staff), loadNeeds(staff)]);
  // What is waiting on each page, shown on its row.
  const wait = {
    "/admin/finance/expenses": needs.find((n) => n.kind === "expense"),
    "/admin/payroll": needs.find((n) => n.kind === "payroll"),
    "/admin/finance/records": needs.find((n) => n.kind === "bank"),
    "/admin/finance/payments": needs.find((n) => n.kind === "issue" || n.kind === "refund"),
    "/admin/approvals": needs.find((n) => n.kind === "price"),
  };
  const spend = pages.some((p) => p.href === "/admin/finance/expenses");
  const rows = (
    <Items label="Money pages">
      {pages.map((p) => (
        <Item
          key={p.href}
          href={p.href}
          icon={p.icon}
          title={p.label}
          sub={wait[p.href]?.title || p.sub}
          tone={wait[p.href] ? "warning" : ""}
        />
      ))}
    </Items>
  );
  return (
    <div>
      <PageHead
        title="Money"
        action={
          spend && (
            <Button href="/admin/finance/expenses?new=1" icon="receipt" size="sm">
              Add expense
            </Button>
          )
        }
      />
      {!totals ? (
        <div className="max-w-3xl">{rows}</div>
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:items-start lg:gap-5">
          <div>
            <section className="mb-3 rounded-[28px] bg-band p-5 text-on-band lg:p-[26px]">
              <Link href="/admin/money/where" className="block text-on-band no-underline">
                <span className="block text-[13px] text-on-band/75">Total money, all accounts and cash</span>
                <Money value={totals.total} className="mt-1.5 block text-[40px] lg:text-[42px]" />
                <span className="mt-1.5 block text-[13px] text-on-band/75 lg:hidden">See where it is</span>
              </Link>
              {spend && (
                <Link
                  href="/admin/finance/expenses?new=1"
                  className="mt-[18px] flex h-[46px] items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-deep no-underline transition-transform active:scale-[0.97] dark:bg-primary dark:text-on-primary lg:hidden"
                >
                  <Icon name="receipt" size={18} />
                  Add expense
                </Link>
              )}
            </section>
            <div className="hidden lg:block">
              <Places places={totals.places} />
            </div>
          </div>
          <div>
            <div className="lg:hidden">{rows}</div>
            {/* Computers: the same pages as chips, with the latest money in and out under them. */}
            <nav aria-label="Money pages" className="mb-3.5 hidden flex-wrap gap-2 lg:flex">
              {pages.map((p) => (
                <Link
                  key={p.href}
                  href={p.href}
                  className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-full bg-card px-4 text-sm font-medium text-fg no-underline transition-colors hover:bg-tint"
                >
                  {p.label}
                  {wait[p.href] && (
                    <span className="grid h-5 min-w-[20px] place-items-center rounded-full bg-warning-bg px-1.5 text-xs font-semibold tabular-nums text-warning-fg">
                      {wait[p.href].n}
                      <span className="sr-only"> waiting</span>
                    </span>
                  )}
                </Link>
              ))}
            </nav>
            <Movements rows={moves} />
          </div>
        </div>
      )}
    </div>
  );
}

const Places = ({ places }) => (
  <Items label="Accounts and cash">
    {places.map((p) => (
      <Item key={p.id} href={p.href} icon={p.icon} title={p.name} sub={p.note} value={naira(p.amount)} />
    ))}
  </Items>
);

/** The latest money in and out, on computers (phones have Transactions for this). */
const Movements = ({ rows }) => (
  <section className="hidden overflow-x-auto rounded-card bg-card px-3 pb-2 shadow-sm lg:block">
    <table className="jobs-table">
      <caption className="px-3 pt-4 text-left text-[19px] font-bold tracking-[-0.025em]">
        Latest money in and out
      </caption>
      <thead>
        <tr>
          <th>Who</th>
          <th>Account</th>
          <th>Status</th>
          <th className="!text-right">Amount</th>
        </tr>
      </thead>
      <tbody>
        {!rows.length && (
          <tr>
            <td colSpan={4} className="!py-10 text-center text-muted">
              No money in or out yet.
            </td>
          </tr>
        )}
        {rows.map((r) => (
          <tr key={r.id}>
            <td>
              <span className="font-semibold">{r.memo}</span>
              <span className="block text-[13px] text-muted">{r.when.replace(/^[ty]/, (x) => x.toUpperCase())}</span>
            </td>
            <td>{r.account}</td>
            <td>
              <Badge tone={r.tone} dot>
                {r.status}
              </Badge>
            </td>
            <td className="whitespace-nowrap text-right tabular-nums">
              {r.amount < 0 ? "−" : "+"}
              {naira(Math.abs(r.amount))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </section>
);
