import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { financeAccess, financeView, loadStatement } from "@/lib/finance-page";
import { loadIncome } from "@/lib/income-page";
import { naira } from "@/lib/format";
import Statements from "@/components/admin/finance/Statements";
import { Hint } from "@/components/admin/jobs/parts";
import { Button, EmptyState } from "@/components/ui/core";
import { Head, Item, Items, Money } from "@/components/ui/rows";
import LinkTabs from "@/components/admin/money/LinkTabs";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Income and expenses" };

/** Income and expenses (approved 27 Dec 2026). With ?view= it is one of the printable statements opened from Reports. */
export default async function Finance({ searchParams }) {
  const me = await requireStaff(null),
    q = (await searchParams) || {},
    access = await financeAccess(me);
  if (!access) redirect("/admin");
  const view = financeView(access, q.view);
  if (view) {
    const s = await loadStatement(me, q, view);
    return (
      <div className="space-y-5">
        <PageHead title={s.sheet.title} back="/admin/finance/books" />
        <Statements s={s} />
      </div>
    );
  }
  const d = await loadIncome(me, q.p);
  if (!d) redirect("/admin?denied=1");
  return (
    <div>
      <PageHead
        title="Income and expenses"
        back="/admin/money"
        action={
          d.canAdd && (
            <Button href="/admin/finance/expenses/new" icon="plus" size="sm">
              Add expense
            </Button>
          )
        }
      />
      <div className="max-w-3xl">
        <LinkTabs
          label="Period"
          value={d.period}
          tabs={d.periods.map((p) => ({ ...p, href: p.id ? `/admin/finance?p=${p.id}` : "/admin/finance" }))}
        />
        <section className="mt-3 rounded-[28px] bg-band p-5 text-on-band lg:p-[26px]">
          <p className="text-[13px] text-on-band/75">{d.title}</p>
          <Money value={d.left} className="mt-1.5 block text-[40px] lg:text-[42px]" />
          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
            {[
              ["Came in", d.came],
              ["Went out", d.went],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[13px] text-on-band/75">{k}</dt>
                <dd className="text-xl font-bold tabular-nums tracking-[-0.03em]">{naira(v)}</dd>
              </div>
            ))}
          </dl>
        </section>
        <Head title="What we spent on" action={d.canAdd && { href: "/admin/finance/expenses", label: "See all" }} />
        {d.groups.length ? (
          <Items label="What we spent on">
            {d.groups.map((g) => (
              <Item key={g.id} icon={g.icon} title={g.name} value={naira(g.amount)} />
            ))}
          </Items>
        ) : (
          <EmptyState icon="receipt" title="Nothing spent yet">
            Every expense, transfer and pay run shows here by itself.
          </EmptyState>
        )}
        {access.canStatements && (
          <Hint className="mt-4 px-2">
            Came in is what customers have paid. Reports, Profit and loss also counts work billed but not paid yet.
          </Hint>
        )}
      </div>
    </div>
  );
}
