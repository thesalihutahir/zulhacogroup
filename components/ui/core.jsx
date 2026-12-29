import Link from "@/components/ui/Link";

import { ICONS } from "@/lib/icons";

/** Solid icons (Phosphor "fill" weight, MIT). One visual style everywhere: filled, 256-unit grid, scales cleanly. */
export const Icon = ({ name, size = 24, className = "", label }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 256 256"
    fill="currentColor"
    aria-hidden={label ? undefined : "true"}
    role={label ? "img" : undefined}
    aria-label={label}
    focusable="false"
    className={`shrink-0 ${className}`}
  >
    <path d={ICONS[name] || ICONS.info} />
  </svg>
);

/** "ghost" is the quietest button: see-through with a thin line, so it never reads as plain words. */
const VARIANTS = {
  primary: "bg-primary text-on-primary border-primary hover:bg-primary-hover hover:border-primary-hover",
  outline: "bg-transparent text-fg border-line hover:border-fg/40",
  soft: "bg-tint text-fg border-line hover:bg-line",
  ghost: "bg-transparent text-fg border-fg/25 hover:border-fg/50 hover:bg-panel",
  danger: "bg-danger-solid text-danger-on border-danger-solid hover:opacity-90",
};
const SIZES = { sm: "min-h-[38px] px-4 text-sm", md: "min-h-[50px] px-6", lg: "min-h-[56px] px-8 text-lg" };
export function buttonClass({ variant = "primary", size = "md", block = false, className = "" } = {}) {
  return `inline-flex select-none items-center justify-center gap-2 rounded-full ${variant === "ghost" || variant === "soft" ? "border" : "border-2"} font-semibold no-underline transition-[background-color,border-color,color,transform] duration-200 ease-out active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${block ? "w-full" : ""} ${className}`;
}
/** Button or link (when href is given). */
export function Button({ href, variant, size, block, className, children, icon, loading, ...rest }) {
  const cls = buttonClass({ variant, size, block, className });
  const inner = (
    <>
      {loading ? <Spinner size={18} /> : icon && <Icon name={icon} size={18} />}
      {children}
    </>
  );
  return href ? (
    <Link href={href} className={cls} {...rest}>
      {inner}
    </Link>
  ) : (
    <button type="button" className={cls} disabled={loading || rest.disabled} {...rest}>
      {inner}
    </button>
  );
}
export const IconButton = ({ icon, label, className = "", size = 40, ...rest }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    style={{ width: size, height: size }}
    className={`grid shrink-0 place-items-center rounded-full text-fg transition duration-200 hover:bg-panel active:scale-90 ${className}`}
    {...rest}
  >
    <Icon name={icon} size={20} />
  </button>
);
export const Spinner = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" className="animate-spin" aria-label="Loading" role="img">
    <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
    <path d="M21 12a9 9 0 00-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

const TONES = {
  neutral: "bg-panel text-fg",
  success: "bg-success-bg text-success-fg",
  warning: "bg-warning-bg text-warning-fg",
  danger: "bg-danger-bg text-danger-fg",
  info: "bg-info-bg text-info-fg",
  primary: "bg-primary text-on-primary",
};
/** Text colour of a status shown as a dot and a coloured word (23 Dec 2026 design: no fill). */
const DOT_TONES = {
  success: "text-success-fg",
  warning: "text-warning-fg",
  danger: "text-danger-fg",
  info: "text-primary dark:text-info-fg",
};
export const Badge = ({ tone = "neutral", children, dot = false, className = "" }) =>
  dot && DOT_TONES[tone] ? (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold ${DOT_TONES[tone]} ${className}`}
    >
      <span className="h-[7px] w-[7px] rounded-full bg-current" />
      {children}
    </span>
  ) : (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]} ${className}`}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
/** Count bubble for notifications (solid error colour, white count). */
export const CountBadge = ({ n }) =>
  n > 0 ? (
    <span
      key={n}
      className="inline-grid min-w-[18px] animate-pop place-items-center rounded-full bg-danger-solid px-1 text-[11px] leading-[18px] text-danger-on"
    >
      {n > 99 ? "99+" : n}
    </span>
  ) : null;
export const Skeleton = ({ className = "h-4 w-full" }) => (
  <div className={`skeleton ${className}`} aria-hidden="true" />
);
export const Avatar = ({ name = "?", size = 36, className = "", src = null }) => {
  if (src)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small profile photos from Storage or Google; next/image adds nothing here
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        referrerPolicy="no-referrer"
        style={{ width: size, height: size }}
        className={`shrink-0 rounded-full bg-tint object-cover ${className}`}
      />
    );
  const ini = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join("");
  return (
    <span
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={`grid shrink-0 place-items-center rounded-full bg-primary text-on-primary ${className}`}
      aria-hidden="true"
    >
      {ini || "?"}
    </span>
  );
};
export const EmptyState = ({ icon = "box", title, children, action, plain = false }) => (
  <div
    className={`grid place-items-center px-6 py-12 text-center ${plain ? "border-y border-line" : "rounded-card bg-card shadow-sm"}`}
  >
    <span className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-tint text-link">
      <Icon name={icon} size={26} />
    </span>
    <p className="text-lg">{title}</p>
    {children && <p className="mt-1 max-w-sm text-muted">{children}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);
export const Progress = ({ value = 0, className = "" }) => (
  <div
    className={`h-2 overflow-hidden rounded-full bg-panel ${className}`}
    role="progressbar"
    aria-valuenow={Math.round(value)}
    aria-valuemin={0}
    aria-valuemax={100}
  >
    <div
      className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
      style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
    />
  </div>
);
export const Divider = ({ className = "" }) => <hr className={`border-0 border-t border-line ${className}`} />;
/** Responsive data table: a real table from 640px up, stacked cards on phones. columns: [{key,label,render?,className?}] */
export function DataTable({ columns, rows, rowKey = "id", empty, onRowHref }) {
  if (!rows.length) return empty || <EmptyState title="Nothing here yet" />;
  const cell = (c, r) => (c.render ? c.render(r) : (r[c.key] ?? "–"));
  return (
    <>
      <div className="hidden overflow-x-auto sm:block">
        <table className="table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={c.className}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[rowKey]}>
                {columns.map((c) => (
                  <td key={c.key} className={c.className}>
                    {cell(c, r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="grid gap-3 sm:hidden">
        {rows.map((r) => (
          <li key={r[rowKey]} className="rounded-row bg-card p-4 shadow-sm">
            {columns.map((c, i) => (
              <div key={c.key} className={i === 0 ? "mb-2 text-base" : "flex justify-between gap-4 py-1 text-sm"}>
                {i === 0 ? (
                  cell(c, r)
                ) : (
                  <>
                    <span className="text-muted">{c.label}</span>
                    <span className="text-right">{cell(c, r)}</span>
                  </>
                )}
              </div>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}
