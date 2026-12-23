"use client";
import { useRef, useState } from "react";
import { Icon } from "./core";
import { useIsoLayoutEffect } from "@/lib/hooks";

/** Segmented tabs with a sliding pill. tabs: [{id,label,badge?}] */
export function Tabs({ tabs, value, onChange, className = "" }) {
  const wrap = useRef(null);
  // Keep the selected chip in view when the row scrolls sideways.
  useIsoLayoutEffect(() => {
    const box = wrap.current,
      el = box?.querySelector(`[data-tab="${value}"]`);
    if (!el || box.scrollWidth <= box.clientWidth) return;
    if (el.offsetLeft < box.scrollLeft || el.offsetLeft + el.offsetWidth > box.scrollLeft + box.clientWidth)
      box.scrollLeft = el.offsetLeft - 16;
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
      className={`no-scrollbar relative flex w-fit max-w-full gap-2 overflow-x-auto ${className}`}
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
          className={`relative min-h-[40px] shrink-0 whitespace-nowrap rounded-full px-4 text-base font-medium transition-colors duration-200 ${value === t.id ? "chip-on" : "bg-card text-fg hover:bg-tint"}`}
        >
          {t.label}
          {t.badge ? (
            <span
              className={`ml-1.5 inline-grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums ${value === t.id ? "chip-count" : "bg-panel"}`}
            >
              {t.badge}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
export function Accordion({ items, className = "", plain = false }) {
  const [open, setOpen] = useState(null);
  const px = plain ? "" : "px-5";
  return (
    <div
      className={`divide-y divide-line ${plain ? "border-y border-line text-[17px]" : "rounded-card bg-card shadow-sm"} ${className}`}
    >
      {items.map((it) => (
        <div key={it.id}>
          <button
            type="button"
            aria-expanded={open === it.id}
            onClick={() => setOpen(open === it.id ? null : it.id)}
            className={`flex min-h-[60px] w-full items-center justify-between gap-4 ${px} text-left ${plain ? "font-medium" : ""}`}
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
              <div className={`${px} pb-5 text-muted`}>{it.body}</div>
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
