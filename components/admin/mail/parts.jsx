"use client";
import { Icon } from "@/components/ui/core";

export const sizeOf = (n) =>
  n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`;

/** A round icon button inside a bar. */
export const Tool = ({ icon, label, on, className = "", size = 40, ...rest }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    style={{ width: size, height: size }}
    className={`grid shrink-0 place-items-center rounded-full transition duration-200 hover:bg-panel active:scale-90 disabled:pointer-events-none disabled:opacity-35 ${on ? "bg-tint" : ""} ${className}`}
    {...rest}
  >
    <Icon name={icon} size={20} />
  </button>
);
/** A round button on the page itself, as in the page's title row. */
export const Round = ({ icon, label, on, className = "", ...rest }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={`grid h-11 w-11 shrink-0 place-items-center rounded-full shadow-sm transition-transform duration-200 ease-out active:scale-90 disabled:opacity-40 ${on ? "bg-primary text-on-primary" : "bg-card text-fg"} ${className}`}
    {...rest}
  >
    <Icon name={icon} size={20} />
  </button>
);
export const Num = ({ n }) =>
  n > 0 ? (
    <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-link px-1.5 text-xs font-semibold tabular-nums text-card">
      {n > 98 ? "99+" : n}
    </span>
  ) : null;

const lagos = (ms) => new Date(ms + 3600000);
const day = (ms) => Math.floor((ms + 3600000) / 86400000);
/** The heading an email stands under in a list. */
export function dayLabel(at, now) {
  const ago = day(now) - day(at);
  if (ago < 0) return "Later";
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  if (ago < 7) return "This week";
  return lagos(at).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}
/** Its time, short: the clock for today and yesterday, else the date. */
export function shortWhen(at, now) {
  const d = lagos(at);
  return Math.abs(day(now) - day(at)) < 2
    ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" })
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
/** Times to hide an email until, or to send it at: [{ label, at }], on this device's clock. */
export function laterTimes(now = Date.now()) {
  const at = (days, h) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(h, 0, 0, 0);
    return d.getTime();
  };
  const toMonday = (8 - new Date(now).getDay()) % 7 || 7;
  return [
    ...(at(0, 17) > now + 3600_000 ? [{ label: "This evening", say: "5:00 PM", at: at(0, 17) }] : []),
    { label: "Tomorrow morning", say: "8:00 AM", at: at(1, 8) },
    ...(toMonday > 1 ? [{ label: "Monday morning", say: "8:00 AM", at: at(toMonday, 8) }] : []),
  ];
}
