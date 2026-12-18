import { Icon } from "@/components/ui/core";
import CountUp from "./CountUp";

export const Panel = ({ title, action, children, className = "" }) => (
  <section className={`rounded-3xl bg-card p-5 shadow-sm ring-1 ring-line ${className}`}>
    {(title || action) && (
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="!text-lg">{title}</h3>
        {action}
      </div>
    )}
    {children}
  </section>
);
export function Stat({ label, value, format = "number", hint, tone = "", href, icon }) {
  const body = (
    <div
      className={`flex h-full flex-col justify-between gap-3 rounded-3xl p-5 shadow-sm ring-1 ring-line transition ${tone === "danger" ? "bg-danger-bg text-danger-fg" : tone === "warning" ? "bg-warning-bg text-warning-fg" : "bg-card"} ${href ? "hover:-translate-y-0.5 hover:shadow-md" : ""}`}
    >
      <div className="flex items-center justify-between">
        <p className="text-sm opacity-80">{label}</p>
        {icon && <Icon name={icon} size={18} className="opacity-70" />}
      </div>
      <p className="text-3xl sm:text-4xl">
        {typeof value === "number" ? <CountUp value={value} format={format} /> : (value ?? "–")}
      </p>
      {hint && <p className="text-xs opacity-75">{hint}</p>}
    </div>
  );
  return href ? (
    <a href={href} className="no-underline">
      {body}
    </a>
  ) : (
    body
  );
}
/** Tiny SVG bar chart (no library). data: [{day, n}] */
export function Bars({ data, height = 90 }) {
  const max = Math.max(1, ...data.map((d) => d.n)),
    w = 100 / data.length;
  return (
    <svg
      viewBox={`0 0 100 ${height}`}
      preserveAspectRatio="none"
      className="h-24 w-full"
      role="img"
      aria-label="Bar chart"
    >
      {data.map((d, i) => {
        const h = (d.n / max) * (height - 8);
        return (
          <rect
            key={i}
            x={i * w + w * 0.15}
            y={height - h}
            width={w * 0.7}
            height={Math.max(h, d.n ? 2 : 0.8)}
            rx="1.2"
            className={d.n ? "fill-primary" : "fill-line"}
          />
        );
      })}
    </svg>
  );
}
export function BarList({ rows, format = (n) => n, empty = "Nothing yet." }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate">{r.label}</span>
            <span className="shrink-0 text-muted">{format(r.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-panel">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
              style={{ width: `${(r.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
export const Grid = ({ children, cols = "sm:grid-cols-2 lg:grid-cols-4" }) => (
  <div className={`grid gap-4 ${cols}`}>{children}</div>
);
export const Row = ({ children }) => (
  <div className="flex items-center justify-between gap-3 border-b border-line/70 py-2.5 text-sm last:border-0">
    {children}
  </div>
);
