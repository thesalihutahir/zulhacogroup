import { Children } from "react";
import { Icon } from "@/components/ui/core";
import { ArrangeFigures } from "./Arrange";
import { IconCircle } from "@/components/ui/app";
import CountUp from "./CountUp";

/* Dashboard building blocks on the app kit. No charts: figures and plain lists only (DESIGN.md). */

export const Panel = ({ title, action, children, className = "" }) => (
  <section className={`rounded-card bg-card p-5 shadow-sm ${className}`}>
    {(title || action) && (
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="!text-[1rem] !font-semibold !tracking-[-0.01em]">{title}</h3>
        {action}
      </div>
    )}
    {children}
  </section>
);
export function Stat({ label, value, format = "number", hint, tone = "", href, icon }) {
  const toneCls =
    tone === "danger"
      ? "bg-danger-bg text-danger-fg"
      : tone === "warning"
        ? "bg-warning-bg text-warning-fg"
        : "bg-card";
  const figure = typeof value === "number" ? <CountUp value={value} format={format} /> : (value ?? "–");
  // Phones: one row in a card list (icon, label, figure), like a bank app's recent transactions.
  const row = (
    <div className="flex items-center gap-3 px-4 py-3 sm:hidden">
      <IconCircle
        icon={icon || "chart"}
        size={40}
        className={
          tone === "danger"
            ? "!bg-danger-bg !text-danger-fg"
            : tone === "warning"
              ? "!bg-warning-bg !text-warning-fg"
              : ""
        }
      />
      <div className="min-w-0 flex-1">
        <p className="text-base font-medium leading-snug text-fg">{label}</p>
        {hint && <p className="truncate text-xs text-muted">{hint}</p>}
      </div>
      <p
        className={`shrink-0 text-[1.0625rem] font-semibold tabular-nums ${tone === "danger" ? "text-danger-fg" : tone === "warning" ? "text-warning-fg" : "text-fg"}`}
      >
        {figure}
      </p>
      {href && <Icon name="right" size={16} className="shrink-0 text-muted" />}
    </div>
  );
  const tile = (
    <div
      className={`hidden h-full flex-col justify-between gap-2 rounded-card p-4 shadow-sm transition-shadow sm:flex sm:p-5 ${toneCls} ${href ? "hover:shadow-md" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm opacity-80">{label}</p>
        {icon && <Icon name={icon} size={18} className="shrink-0 opacity-60" />}
      </div>
      <p className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] tabular-nums">{figure}</p>
      {hint && <p className="text-xs opacity-75">{hint}</p>}
    </div>
  );
  return href ? (
    <a href={href} className="block text-fg no-underline">
      {row}
      {tile}
    </a>
  ) : (
    <div>
      {row}
      {tile}
    </div>
  );
}
/** Daily counts as plain figures: the total, this week and the week before. data: [{day, n}] or the three numbers. */
export function Bars({ data, total: t, recent: r, before: b }) {
  const total = t ?? data.reduce((s, d) => s + d.n, 0);
  const half = data ? Math.floor(data.length / 2) : 0;
  const recent = r ?? data.slice(half).reduce((s, d) => s + d.n, 0),
    before = b ?? total - recent;
  return (
    <div>
      <p className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] tabular-nums">{total}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3 text-sm">
        <div>
          <dt className="text-muted">Last 7 days</dt>
          <dd className="font-medium tabular-nums">{recent}</dd>
        </div>
        <div>
          <dt className="text-muted">7 days before</dt>
          <dd className="font-medium tabular-nums">{before}</dd>
        </div>
      </dl>
    </div>
  );
}
/** Label and value rows. */
export function BarList({ rows, format = (n) => n, empty = "Nothing yet." }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.label} className="flex justify-between gap-3 py-2.5 text-base">
          <span className="truncate">{r.label}</span>
          <span className="shrink-0 font-medium tabular-nums">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}
/** Figures: one card of rows on phones, a grid of tiles from small tablets up.
 *  With `arrange` ({ id, title, order }), Home shows two rows on phones with More, and the person can reorder them. */
export const Grid = ({ children, cols = "grid-cols-2 lg:grid-cols-4", arrange }) => {
  if (arrange) {
    const items = Children.toArray(children)
      .filter((c) => c && c.props)
      .map((c) => ({ key: String(c.props.label), label: String(c.props.label), node: c }));
    return <ArrangeFigures id={arrange.id} title={arrange.title} order={arrange.order} items={items} cols={cols} />;
  }
  return (
    <div
      className={`flex flex-col divide-y divide-line overflow-hidden rounded-card bg-card shadow-sm sm:grid sm:divide-y-0 sm:overflow-visible sm:rounded-none sm:bg-transparent sm:shadow-none sm:gap-4 ${cols}`}
    >
      {children}
    </div>
  );
};
export const Row = ({ children }) => (
  <div className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-base last:border-0">
    {children}
  </div>
);
