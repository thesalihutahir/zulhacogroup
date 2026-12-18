"use client";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/core";

const fmt = (n) => "₦" + Math.round(n).toLocaleString("en-NG");
const short = (n) => {
  const a = Math.abs(n),
    s = n < 0 ? "−" : "";
  return a >= 1e9
    ? `${s}₦${(a / 1e9).toFixed(1)}bn`
    : a >= 1e6
      ? `${s}₦${(a / 1e6).toFixed(1)}m`
      : a >= 1e3
        ? `${s}₦${Math.round(a / 1e3)}k`
        : `${s}₦${Math.round(a)}`;
};
const mon = (m) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
const monYear = (m) =>
  new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/* Chart colours: validated categorical slots (light and dark steps). Text never takes a series colour. */
const VIZ_CSS = `.viz{--s1:#257de0;--s2:#f47230;--s3:#00b894;--s4:#f2a600;--s5:#ee7fac;--s6:#008a17}
:root[data-theme="dark"] .viz{--s1:#338ced;--s2:#e76624;--s3:#00a888;--s4:#d28e05;--s5:#e24d8b;--s6:#0aac23}`;

function Kpi({ label, icon, value, chg, goodWhenUp = true, hint }) {
  const dir = chg == null ? 0 : chg > 0 ? 1 : chg < 0 ? -1 : 0,
    good = dir === 0 ? null : dir > 0 === goodWhenUp;
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-line sm:p-5">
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

/** Income and expenses by month: two 2px lines, one axis (both in naira), crosshair tooltip, end labels, table view. */
function TrendChart({ data }) {
  const [hover, setHover] = useState(null),
    [table, setTable] = useState(false),
    box = useRef(null);
  const W = 640,
    H = 240,
    L = 52,
    R = 72,
    T = 14,
    B = 28,
    iw = W - L - R,
    ih = H - T - B;
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expenses]));
  const step = (() => {
    const raw = max / 4,
      p = 10 ** Math.floor(Math.log10(raw)),
      n = raw / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
  })();
  const top = step * 4,
    x = (i) => L + (data.length === 1 ? iw / 2 : (i * iw) / (data.length - 1)),
    y = (v) => T + ih - (Math.max(0, v) / top) * ih;
  const path = (k) => data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join("");
  const empty = data.every((d) => !d.income && !d.expenses);
  const move = (e) => {
    const r = box.current.getBoundingClientRect(),
      px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - L) / iw) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  };
  const last = data.length - 1,
    endY = [y(data[last].income), y(data[last].expenses)];
  if (Math.abs(endY[0] - endY[1]) < 14) {
    const mid = (endY[0] + endY[1]) / 2,
      up = data[last].income >= data[last].expenses;
    endY[0] = mid + (up ? -8 : 8);
    endY[1] = mid + (up ? 8 : -8);
  }
  return (
    <section className="viz rounded-2xl bg-card p-4 ring-1 ring-line sm:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="flex-1 !text-lg">Income and expenses</h2>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <span className="h-0.5 w-4 rounded-full bg-[var(--s1)]" />
          Income
        </span>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <span className="h-0.5 w-4 rounded-full bg-[var(--s2)]" />
          Expenses
        </span>
        <button type="button" onClick={() => setTable((t) => !t)} className="text-xs font-medium text-link underline">
          {table ? "Show chart" : "Show as table"}
        </button>
      </div>
      {table ? (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Month</th>
                <th className="text-right">Income</th>
                <th className="text-right">Expenses</th>
                <th className="text-right">Net</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.month}>
                  <td>{monYear(d.month)}</td>
                  <td className="text-right">{fmt(d.income)}</td>
                  <td className="text-right">{fmt(d.expenses)}</td>
                  <td className={`text-right ${d.profit < 0 ? "text-danger-fg" : ""}`}>{fmt(d.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg
            ref={box}
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full touch-pan-y"
            role="img"
            aria-label={`Income and expenses for the last ${data.length} months`}
            onPointerMove={move}
            onPointerDown={move}
            onPointerLeave={() => setHover(null)}
          >
            {[0, 1, 2, 3, 4].map((k) => (
              <g key={k}>
                <line x1={L} x2={W - R} y1={y(step * k)} y2={y(step * k)} stroke="rgb(var(--c-line))" strokeWidth="1" />
                <text
                  x={L - 8}
                  y={y(step * k) + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="rgb(var(--c-muted))"
                  className="num"
                >
                  {short(step * k)}
                </text>
              </g>
            ))}
            {data.map(
              (d, i) =>
                (i % Math.ceil(data.length / 6) === 0 || i === last) && (
                  <text key={d.month} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="rgb(var(--c-muted))">
                    {mon(d.month)}
                  </text>
                )
            )}
            {hover != null && (
              <line x1={x(hover)} x2={x(hover)} y1={T} y2={T + ih} stroke="rgb(var(--c-fg) / .35)" strokeWidth="1" />
            )}
            {!empty && (
              <>
                <path
                  d={path("expenses")}
                  fill="none"
                  stroke="var(--s2)"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                <path
                  d={path("income")}
                  fill="none"
                  stroke="var(--s1)"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {hover != null &&
                  ["expenses", "income"].map((k) => (
                    <circle
                      key={k}
                      cx={x(hover)}
                      cy={y(data[hover][k])}
                      r="4.5"
                      fill={k === "income" ? "var(--s1)" : "var(--s2)"}
                      stroke="rgb(var(--c-card))"
                      strokeWidth="2"
                    />
                  ))}
                <text x={W - R + 8} y={endY[0] + 4} fontSize="11" fontWeight="600" fill="rgb(var(--c-fg))">
                  Income
                </text>
                <text x={W - R + 8} y={endY[1] + 4} fontSize="11" fontWeight="600" fill="rgb(var(--c-fg))">
                  Expenses
                </text>
              </>
            )}
            {empty && (
              <text x={L + iw / 2} y={T + ih / 2} textAnchor="middle" fontSize="13" fill="rgb(var(--c-muted))">
                No income or expenses posted yet
              </text>
            )}
          </svg>
          {hover != null && !empty && (
            <div
              className="pointer-events-none absolute top-0 z-10 min-w-[150px] rounded-xl bg-fg px-3 py-2 text-xs text-page shadow-md"
              style={{ left: `clamp(0px, calc(${(x(hover) / W) * 100}% - 75px), calc(100% - 150px))` }}
            >
              <p className="mb-1 font-semibold">{monYear(data[hover].month)}</p>
              <p className="flex justify-between gap-3">
                <span>Income</span>
                <span className="num">{fmt(data[hover].income)}</span>
              </p>
              <p className="flex justify-between gap-3">
                <span>Expenses</span>
                <span className="num">{fmt(data[hover].expenses)}</span>
              </p>
              <p className="mt-1 flex justify-between gap-3 border-t border-page/20 pt-1 font-semibold">
                <span>Net</span>
                <span className="num">{fmt(data[hover].profit)}</span>
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Spending by category: one segmented bar (whole = total spend) and a labelled list with figures. */
function Breakdown({ parts, total }) {
  const [hover, setHover] = useState(null);
  return (
    <section className="viz rounded-2xl bg-card p-4 ring-1 ring-line sm:p-5">
      <h2 className="mb-1 !text-lg">Where the money went</h2>
      <p className="mb-4 text-sm text-muted">
        {total ? (
          <>
            Total spending <span className="num font-semibold text-fg">{fmt(total)}</span>
          </>
        ) : (
          "No expenses in this period."
        )}
      </p>
      {total > 0 && (
        <>
          <div
            className="mb-4 flex h-3 gap-[2px] overflow-hidden rounded-full"
            role="img"
            aria-label="Spending by category"
          >
            {parts.map((p, i) => (
              <span
                key={p.code}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                className={`h-full transition-opacity ${hover != null && hover !== i ? "opacity-40" : ""}`}
                style={{ width: `${(p.amount / total) * 100}%`, background: `var(--s${p.slot})` }}
              />
            ))}
          </div>
          <ul className="space-y-2.5">
            {parts.map((p, i) => (
              <li
                key={p.code}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                className="flex items-center gap-3 text-sm"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: `var(--s${p.slot})` }} />
                <span className="flex-1 truncate">{p.name}</span>
                <span className="num text-muted">{Math.round((p.amount / total) * 100)}%</span>
                <span className="num w-28 text-right font-medium">{fmt(p.amount)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Transactions({ items }) {
  return (
    <section className="rounded-2xl bg-card p-4 ring-1 ring-line sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="!text-lg">Recent money in and out</h2>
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

function Budgets({ lines, month, canManage }) {
  return (
    <section className="rounded-2xl bg-card p-4 ring-1 ring-line sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="!text-lg">
          Budget status <span className="text-sm font-normal text-muted">{monYear(month)}</span>
        </h2>
        {canManage && (
          <Link
            href="/admin/finance/budgets"
            className="flex items-center gap-1 text-sm font-medium text-link no-underline hover:underline"
          >
            Budgets
            <Icon name="right" size={14} />
          </Link>
        )}
      </div>
      {!lines.length ? (
        <p className="text-sm text-muted">
          No budget set for this month. {canManage ? "Set one to see spending against plan." : ""}
        </p>
      ) : (
        <ul className="space-y-4">
          {lines.map((b) => {
            const pct = b.budget ? (b.spent / b.budget) * 100 : 0,
              over = pct > 100,
              near = !over && pct >= 85;
            return (
              <li key={b.category}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium">{b.category}</span>
                  <span className="num text-muted">
                    <span className="text-fg">{fmt(b.spent)}</span> of {fmt(b.budget)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-panel">
                  <div
                    className={`h-full rounded-full ${over ? "bg-danger-solid" : near ? "bg-warning-solid" : "bg-primary"}`}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
                {(over || near) && (
                  <p
                    className={`mt-1 flex items-center gap-1 text-xs font-medium ${over ? "text-danger-fg" : "text-warning-fg"}`}
                  >
                    <Icon name="alert" size={13} />
                    {over ? `Over budget by ${fmt(b.spent - b.budget)}` : `${Math.round(pct)}% used`}
                  </p>
                )}
              </li>
            );
          })}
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

/** The finance overview: four figures, the trend, where money went, recent movements and budgets. */
export default function FinanceOverview({
  data,
  preset,
  division,
  divisions,
  periodLabel,
  txns,
  budgets,
  budgetMonth,
  canManageBudgets,
}) {
  const router = useRouter();
  const q = (p, d) => `/admin/finance?p=${p}${d ? `&d=${d}` : ""}`;
  const k = data.kpis,
    hint = useMemo(() => (preset === "month" ? "vs last month" : "vs the period before"), [preset]);
  return (
    <div className="space-y-5">
      <style>{VIZ_CSS}</style>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-lg font-medium">{periodLabel}</p>
          <p className="text-muted">Figures come from the ledger; balances include bank, cash and Paystack.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Period" className="inline-flex rounded-full bg-panel p-1">
            {PRESETS.map(([id, l]) => (
              <Link
                key={id}
                href={q(id, division)}
                aria-current={preset === id ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-sm font-medium no-underline transition ${preset === id ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg"}`}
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
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <TrendChart data={data.trend} />
        <Breakdown parts={data.breakdown} total={data.totalSpend} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Transactions items={txns} />
        <Budgets lines={budgets} month={budgetMonth} canManage={canManageBudgets} />
      </div>
    </div>
  );
}
