"use client";
import { Icon } from "@/components/ui/core";

/** Label on the left, figure on the right. rows: [label, value, strong?] */
export function Lines({ rows, className = "" }) {
  return (
    <dl className={`divide-y divide-line ${className}`}>
      {rows.map(([k, v, strong], i) => (
        <div
          key={typeof k === "string" ? k : i}
          className="flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0"
        >
          <dt className="text-muted">{k}</dt>
          <dd className={`text-right tabular-nums ${strong ? "text-xl font-bold tracking-[-0.02em]" : "font-medium"}`}>
            {v}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Two or three choices in one pill. options: [{ value, label }]. `card`: white, for use on the page itself.
 *  `soft`: the chosen one is white, for a quiet choice inside a form. */
export function Choice({ value, onChange, options, label, card = false, soft = false }) {
  return (
    <div role="radiogroup" aria-label={label} className={`flex gap-1 rounded-full p-1 ${card ? "bg-card" : "bg-tint"}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-[44px] flex-1 rounded-full px-2 text-sm font-semibold transition-colors duration-150 ${value === o.value ? (soft ? "bg-card shadow-sm" : "chip-on") : "text-muted hover:text-fg"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const Hint = ({ icon = "info", children, className = "" }) => (
  <p className={`flex items-start gap-2.5 text-sm text-muted ${className}`}>
    <Icon name={icon} size={18} className="mt-px text-fg" />
    <span>{children}</span>
  </p>
);

/** The big "it is done" top of a finished screen. */
export const Done = ({ icon = "success", title, children }) => (
  <div className="py-2 text-center">
    <span className="done-mark relative mx-auto grid h-16 w-16 place-items-center rounded-[22px] bg-success-bg text-success-fg">
      <Icon name={icon} size={30} />
    </span>
    <p className="mt-4 text-[1.75rem] font-bold leading-tight tracking-[-0.03em]">{title}</p>
    {children && <p className="mt-1.5 text-muted">{children}</p>}
  </div>
);
