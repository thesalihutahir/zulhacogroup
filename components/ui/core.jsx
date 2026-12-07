import Link from "next/link";

const P = {
  menu: <path d="M4 7h16M4 12h16M4 17h16" />, close: <path d="M6 6l12 12M18 6L6 18" />,
  down: <path d="M6 9l6 6 6-6" />, up: <path d="M6 15l6-6 6 6" />, right: <path d="M9 6l6 6-6 6" />, left: <path d="M15 6l-6 6 6 6" />,
  check: <path d="M5 12l5 5 9-10" />, plus: <path d="M12 5v14M5 12h14" />, minus: <path d="M5 12h14" />,
  search: <><circle cx="11" cy="11" r="6" /><path d="M20 20l-4-4" /></>, user: <><circle cx="12" cy="8" r="4" /><path d="M4 20c1-4 4-6 8-6s7 2 8 6" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 19c.8-3.5 3.3-5 6.5-5s5.7 1.5 6.5 5M16 5a3.5 3.5 0 010 7M18 14c2 .6 3.2 2.2 3.5 5" /></>,
  home: <path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" />,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  quote: <><rect x="6" y="4" width="12" height="17" rx="2" /><path d="M9 4h6v3H9zM9 11h6M9 15h6" /></>,
  image: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="M21 16l-5-5-8 8" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />, shield: <><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" /><path d="M9 12l2 2 4-4" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  heart: <path d="M12 20s-7-4.5-7-10a4 4 0 017-2.5A4 4 0 0119 10c0 5.5-7 10-7 10z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" /></>,
  moon: <path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" />, monitor: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  bell: <path d="M6 16V11a6 6 0 1112 0v5l1.5 2h-15zM10 20a2 2 0 004 0" />, cog: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" /></>,
  logout: <path d="M10 4H5a1 1 0 00-1 1v14a1 1 0 001 1h5M15 8l4 4-4 4M19 12H9" />,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />, box: <path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8" />,
  wallet: <><rect x="3" y="6" width="18" height="14" rx="2" /><path d="M3 10h18M16 15h2" /></>, chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 13h6M9 17h6" /></>, calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>, lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></>,
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />, trash: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />, mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  phone: <path d="M6 3h4l2 5-2.5 1.5a11 11 0 005 5L16 12l5 2v4a2 2 0 01-2 2A16 16 0 013 5a2 2 0 013-2z" />, filter: <path d="M4 5h16l-6 8v6l-4-2v-4z" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />, info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5h.01" /></>, alert: <><path d="M12 4l9 16H3z" /><path d="M12 10v5M12 17.5h.01" /></>,
  success: <><circle cx="12" cy="12" r="9" /><path d="M8 12.5l3 3 5-6" /></>, error: <><circle cx="12" cy="12" r="9" /><path d="M9 9l6 6M15 9l-6 6" /></>,
  upload: <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />, download: <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />, eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  megaphone: <path d="M4 10v4l12 5V5zM16 8c2 .5 3 2 3 4s-1 3.5-3 4M7 14l1 5h3l-1-4" />, briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V4h6v3M3 13h18" /></>,
  truck: <path d="M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z" />, star: <path d="M12 3l2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.2 9.4l6.1-.8z" />,
  task: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 12l3 3 5-6" /></>, receipt: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />,
  book: <path d="M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h10" />, command: <path d="M9 9V6a3 3 0 10-3 3h12a3 3 0 10-3-3v12a3 3 0 103-3H6a3 3 0 103 3z" />,
};
export const Icon = ({ name, size = 24, className = "", strokeWidth = 1.7 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>{P[name] || P.info}</svg>
);

const VARIANTS = {
  primary: "bg-primary text-on-primary border-primary hover:bg-primary-hover hover:border-primary-hover",
  outline: "bg-transparent text-fg border-fg/80 hover:bg-fg hover:text-page",
  soft: "bg-panel text-fg border-transparent hover:bg-line",
  ghost: "bg-transparent text-fg border-transparent hover:bg-panel",
  danger: "bg-danger-solid text-danger-on border-danger-solid hover:opacity-90",
};
const SIZES = { sm: "min-h-[38px] px-4 text-sm", md: "min-h-[48px] px-6", lg: "min-h-[56px] px-8 text-lg" };
export function buttonClass({ variant = "primary", size = "md", block = false, className = "" } = {}) {
  return `inline-flex select-none items-center justify-center gap-2 rounded-xl2 border-2 no-underline transition duration-200 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${block ? "w-full" : ""} ${className}`;
}
/** Button or link (when href is given). */
export function Button({ href, variant, size, block, className, children, icon, loading, ...rest }) {
  const cls = buttonClass({ variant, size, block, className });
  const inner = <>{loading ? <Spinner size={18} /> : icon && <Icon name={icon} size={18} />}{children}</>;
  return href ? <Link href={href} className={cls} {...rest}>{inner}</Link> : <button type="button" className={cls} disabled={loading || rest.disabled} {...rest}>{inner}</button>;
}
export const IconButton = ({ icon, label, className = "", size = 40, ...rest }) => (
  <button type="button" aria-label={label} title={label} style={{ width: size, height: size }} className={`grid shrink-0 place-items-center rounded-full text-fg transition duration-200 hover:bg-panel active:scale-95 ${className}`} {...rest}><Icon name={icon} size={20} /></button>
);
export const Spinner = ({ size = 20 }) => (<svg width={size} height={size} viewBox="0 0 24 24" className="animate-spin" aria-label="Loading" role="img"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" /><path d="M21 12a9 9 0 00-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>);

const TONES = { neutral: "bg-panel text-fg", success: "bg-success-bg text-success-fg", warning: "bg-warning-bg text-warning-fg", danger: "bg-danger-bg text-danger-fg", info: "bg-info-bg text-info-fg", primary: "bg-primary text-on-primary" };
export const Badge = ({ tone = "neutral", children, dot = false, className = "" }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs ${TONES[tone]} ${className}`}>{dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}{children}</span>
);
/** Count bubble for notifications (solid error colour, white count). */
export const CountBadge = ({ n }) => (n > 0 ? <span className="inline-grid min-w-[18px] place-items-center rounded-full bg-danger-solid px-1 text-[11px] leading-[18px] text-danger-on">{n > 99 ? "99+" : n}</span> : null);
export const Skeleton = ({ className = "h-4 w-full" }) => <div className={`skeleton ${className}`} aria-hidden="true" />;
export const Avatar = ({ name = "?", size = 36, className = "" }) => {
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join("");
  return <span style={{ width: size, height: size, fontSize: size * 0.38 }} className={`grid shrink-0 place-items-center rounded-full bg-primary text-on-primary ${className}`} aria-hidden="true">{ini || "?"}</span>;
};
export const EmptyState = ({ icon = "box", title, children, action }) => (
  <div className="grid place-items-center rounded-3xl border border-dashed border-line px-6 py-12 text-center"><span className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-tint text-link"><Icon name={icon} size={26} /></span><p className="text-lg">{title}</p>{children && <p className="mt-1 max-w-sm text-muted">{children}</p>}{action && <div className="mt-4">{action}</div>}</div>
);
export const Progress = ({ value = 0, className = "" }) => (<div className={`h-2 overflow-hidden rounded-full bg-panel ${className}`} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>);
export const Divider = ({ className = "" }) => <hr className={`border-0 border-t border-line ${className}`} />;
/** Responsive data table: a real table from 640px up, stacked cards on phones. columns: [{key,label,render?,className?}] */
export function DataTable({ columns, rows, rowKey = "id", empty, onRowHref }) {
  if (!rows.length) return empty || <EmptyState title="Nothing here yet" />;
  const cell = (c, r) => (c.render ? c.render(r) : r[c.key] ?? "–");
  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl2 bg-card ring-1 ring-line sm:block">
        <table className="table"><thead><tr>{columns.map((c) => <th key={c.key} className={c.className}>{c.label}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r[rowKey]} className="transition hover:bg-panel/60">{columns.map((c) => <td key={c.key} className={c.className}>{cell(c, r)}</td>)}</tr>)}</tbody></table>
      </div>
      <ul className="grid gap-3 sm:hidden">{rows.map((r) => (
        <li key={r[rowKey]} className="rounded-xl2 bg-card p-4 shadow-sm ring-1 ring-line">
          {columns.map((c, i) => <div key={c.key} className={i === 0 ? "mb-2 text-base" : "flex justify-between gap-4 py-1 text-sm"}>{i === 0 ? cell(c, r) : <><span className="text-muted">{c.label}</span><span className="text-right">{cell(c, r)}</span></>}</div>)}
        </li>))}</ul>
    </>
  );
}
