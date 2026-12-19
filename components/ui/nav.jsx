"use client";
import { useRef, useState } from "react";
import { Icon } from "./core";
import { useIsoLayoutEffect } from "@/lib/hooks";

/** Segmented tabs with a sliding pill. tabs: [{id,label,badge?}] */
export function Tabs({ tabs, value, onChange, className = "" }) {
  const wrap = useRef(null),
    [ind, setInd] = useState({ left: 0, width: 0 });
  useIsoLayoutEffect(() => {
    const el = wrap.current?.querySelector(`[data-tab="${value}"]`);
    if (el) setInd({ left: el.offsetLeft, width: el.offsetWidth });
  }, [value, tabs]);
  const key = (e) => {
    const i = tabs.findIndex((t) => t.id === value);
    if (e.key === "ArrowRight") onChange(tabs[(i + 1) % tabs.length].id);
    if (e.key === "ArrowLeft") onChange(tabs[(i - 1 + tabs.length) % tabs.length].id);
  };
  return (
    <div
      ref={wrap}
      role="tablist"
      onKeyDown={key}
      className={`no-scrollbar relative flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-card p-1 shadow-sm ${className}`}
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          data-tab={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          tabIndex={value === t.id ? 0 : -1}
          onClick={() => onChange(t.id)}
          className={`relative z-[1] min-h-[40px] whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors duration-200 ${value === t.id ? "text-on-band" : "text-muted hover:text-fg"}`}
        >
          {t.label}
          {t.badge ? (
            <span
              className={`ml-1.5 rounded-full px-1.5 text-xs tabular-nums ${value === t.id ? "bg-on-band/20" : "bg-tint"}`}
            >
              {t.badge}
            </span>
          ) : null}
        </button>
      ))}
      <span
        aria-hidden="true"
        className="absolute bottom-1 top-1 rounded-full bg-band transition-[left,width] duration-200 ease-out"
        style={{ left: ind.left, width: ind.width }}
      />
    </div>
  );
}
export function Accordion({ items, className = "" }) {
  const [open, setOpen] = useState(null);
  return (
    <div className={`divide-y divide-line rounded-card bg-card shadow-sm ${className}`}>
      {items.map((it) => (
        <div key={it.id}>
          <button
            type="button"
            aria-expanded={open === it.id}
            onClick={() => setOpen(open === it.id ? null : it.id)}
            className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 text-left"
          >
            <span>{it.title}</span>
            <Icon
              name="down"
              size={18}
              className={`transition-transform duration-300 ${open === it.id ? "rotate-180" : ""}`}
            />
          </button>
          <div
            className={`grid transition-[grid-template-rows] duration-300 ease-out ${open === it.id ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
          >
            <div className="overflow-hidden">
              <div className="px-5 pb-5 text-muted">{it.body}</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
export function Stepper({ steps, current, className = "" }) {
  return (
    <ol className={`flex items-center gap-2 ${className}`} aria-label="Progress">
      {steps.map((s, i) => (
        <li
          key={s}
          className="flex flex-1 items-center gap-2 last:flex-none"
          aria-current={i === current ? "step" : undefined}
        >
          <span
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm transition ${i < current ? "bg-primary text-on-primary" : i === current ? "bg-fg text-page" : "bg-panel text-muted"}`}
          >
            {i < current ? <Icon name="check" size={16} /> : i + 1}
          </span>
          <span className={`hidden text-sm sm:inline ${i === current ? "" : "text-muted"}`}>{s}</span>
          {i < steps.length - 1 && (
            <span className={`h-0.5 flex-1 rounded-full ${i < current ? "bg-primary" : "bg-line"}`} />
          )}
        </li>
      ))}
    </ol>
  );
}
export function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  const nums = [...new Set([1, page - 1, page, page + 1, pages].filter((n) => n >= 1 && n <= pages))].sort(
    (a, b) => a - b
  );
  return (
    <nav className="flex items-center justify-center gap-1" aria-label="Pagination">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Previous page"
        className="grid h-10 w-10 place-items-center rounded-full hover:bg-panel disabled:opacity-40"
      >
        <Icon name="left" size={18} />
      </button>
      {nums.map((n, i) => (
        <span key={n} className="flex items-center">
          {i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-muted">…</span>}
          <button
            type="button"
            aria-current={n === page ? "page" : undefined}
            onClick={() => onChange(n)}
            className={`grid h-10 min-w-[40px] place-items-center rounded-full px-2 text-sm ${n === page ? "bg-primary text-on-primary" : "hover:bg-panel"}`}
          >
            {n}
          </button>
        </span>
      ))}
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
        aria-label="Next page"
        className="grid h-10 w-10 place-items-center rounded-full hover:bg-panel disabled:opacity-40"
      >
        <Icon name="right" size={18} />
      </button>
    </nav>
  );
}
