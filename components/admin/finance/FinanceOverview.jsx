"use client";
import Link from "next/link";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/core";

const fmt = (n) => "₦" + Math.round(n).toLocaleString("en-NG");
const monYear = (m) =>
  new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

function Kpi({ label, icon, value, chg, goodWhenUp = true, hint }) {
  const dir = chg == null ? 0 : chg > 0 ? 1 : chg < 0 ? -1 : 0,
    good = dir === 0 ? null : dir > 0 === goodWhenUp;
  return (
    <div className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-center gap-2 text-sm font-medium text-muted">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-panel text-fg">
          <Icon name={icon} size={16} />
        </span>
        {label}
      </div>
      <p
        className={`num text-[clamp(1.35rem,4.5vw,1.9rem)] font-semibold leading-none tracking-tight ${value < 0 ? "text-danger-fg" : ""}`}
      >
        {fmt(value)}
      </p>
      <p className="flex items-center gap-1.5 text-xs text-muted">
        {chg == null ? (
          <span>No earlier period to compare</span>
        ) : (
          <>
            <span
              className={`inline-flex items-center gap-0.5 font-semibold ${good == null ? "" : good ? "text-success-fg" : "text-danger-fg"}`}
            >
              <Icon name={dir > 0 ? "trend-up" : dir < 0 ? "trend-down" : "minus"} size={14} />
              {dir > 0 ? "+" : ""}
              {chg}%
            </span>
            <span>{hint}</span>
          </>
        )}
      </p>
    </div>
  );
}

/** Income and expenses by month as plain figures (no chart), newest first. */
function MonthTable({ data }) {
  const rows = [...data].reverse();
  return (
    <section className="min-w-0 rounded-card bg-card p-5 shadow-sm">
      <h2 className="mb-3 !text-[1rem] !font-semibold">Month by month</h2>
      {rows.length ? (
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="table min-w-[420px]">
            <thead>
              <tr>
                <th>Month</th>
                <th className="text-right">Income</th>
                <th className="text-right">Expenses</th>
                <th className="text-right">Profit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.month}>
                  <td>{monYear(r.month)}</td>
                  <td className="num text-right">{fmt(r.income)}</td>
                  <td className="num text-right">{fmt(r.expenses)}</td>
                  <td className={`num py-2.5 text-right font-medium ${r.profit < 0 ? "text-danger-fg" : ""}`}>
                    {fmt(r.profit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted">No ledger entries in this period.</p>
      )}
    </section>
  );
}

function Breakdown({ parts, total }) {
  return (
    <section className="min-w-0 rounded-card bg-card p-5 shadow-sm">
      <h2 className="mb-1 !text-[1rem] !font-semibold">Where the money went</h2>
      <p className="mb-3 text-sm text-muted">
        {total ? (
          <>
            Total spending <span className="num font-semibold text-fg">{fmt(total)}</span>
          </>
        ) : (
          "No expenses in this period."
        )}
      </p>
      {total > 0 && (
        <ul className="divide-y divide-line">
          {parts.map((p) => (
            <li key={p.code} className="flex items-center gap-3 py-2.5 text-base">
              <span className="flex-1 truncate">{p.name}</span>
              <span className="num text-sm text-muted">{Math.round((p.amount / total) * 100)}%</span>
              <span className="num w-28 text-right font-medium">{fmt(p.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Transactions({ items }) {
  return (
    <section className="min-w-0 rounded-card bg-card p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="!text-[1rem] !font-semibold">Recent money in and out</h2>
        <Link
          href="/admin/finance/ledger"
          className="flex items-center gap-1 text-sm font-medium text-link no-underline hover:underline"
        >
          Ledger
          <Icon name="right" size={14} />
        </Link>
      </div>
      {!items.length ? (
        <p className="text-sm text-muted">Payments received and expenses paid will appear here.</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2.5">
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${t.amount > 0 ? "bg-success-bg text-success-fg" : "bg-panel text-fg"}`}
              >
                <Icon name={t.amount > 0 ? "arrow-in" : "arrow-out"} size={16} />
                <span className="sr-only">{t.amount > 0 ? "Money in" : "Money out"}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{t.memo || "Journal"}</span>
                <span className="block text-xs text-muted">
                  {t.date}
                  {t.division ? ` · ${t.division}` : ""}
                </span>
              </span>
              <span className={`num shrink-0 text-sm font-semibold ${t.amount > 0 ? "text-success-fg" : ""}`}>
                {t.amount > 0 ? "+" : "−"}
                {fmt(Math.abs(t.amount))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const PRESETS = [
  ["month", "This month"],
  ["quarter", "3 months"],
  ["half", "6 months"],
  ["year", "12 months"],
];

/** The finance overview: four figures, month-by-month figures, where money went and recent movements. No charts. */
export default function FinanceOverview({ data, preset, division, divisions, periodLabel, txns }) {
  const router = useRouter();
  const q = (p, d) => `/admin/finance?p=${p}${d ? `&d=${d}` : ""}`;
  const k = data.kpis,
    hint = useMemo(() => (preset === "month" ? "vs last month" : "vs the period before"), [preset]);
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-lg font-medium">{periodLabel}</p>
          <p className="text-muted">Figures come from the ledger; balances include bank, cash and Paystack.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav
            aria-label="Period"
            className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-full bg-card p-1 shadow-sm"
          >
            {PRESETS.map(([id, l]) => (
              <Link
                key={id}
                href={q(id, division)}
                aria-current={preset === id ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-sm font-medium no-underline transition ${preset === id ? "bg-band text-on-band" : "text-muted hover:text-fg"}`}
              >
                {l}
              </Link>
            ))}
          </nav>
          {divisions.length > 1 && (
            <label className="relative">
              <span className="sr-only">Division</span>
              <select
                value={division || ""}
                onChange={(e) => router.push(q(preset, e.target.value))}
                className="input !min-h-[40px] !w-auto !rounded-full !py-1 pr-8 text-sm font-medium"
              >
                {divisions.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Total balance" icon="bank" value={k.balance.value} chg={k.balance.change} hint={hint} />
        <Kpi label="Income" icon="arrow-in" value={k.income.value} chg={k.income.change} hint={hint} />
        <Kpi
          label="Expenses"
          icon="arrow-out"
          value={k.expenses.value}
          chg={k.expenses.change}
          goodWhenUp={false}
          hint={hint}
        />
        <Kpi label="Net profit" icon="coins" value={k.profit.value} chg={k.profit.change} hint={hint} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <MonthTable data={data.trend} />
        <Breakdown parts={data.breakdown} total={data.totalSpend} />
      </div>
      <Transactions items={txns} />
    </div>
  );
}
