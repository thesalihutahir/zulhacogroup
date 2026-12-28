"use client";
import Link from "next/link";
import { Icon } from "@/components/ui/core";

/** The floating pill nav bar on phones (23 Dec 2026 design, same as the Android app): a charcoal pill 16px from the
 *  screen edges. The current tab is a light pill with its icon and name; the others show their icon only (their
 *  name stays for screen readers); the main action is a round primary button.
 *  items: [{ key, href?, onClick?, label, icon, main?, active?, render? }] — `render(cls, active)` draws a custom tab. */
export default function PillNav({ items, label }) {
  return (
    <nav
      aria-label={label}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(14px,env(safe-area-inset-bottom))] print:hidden sm:hidden"
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-canvas via-canvas/80 to-transparent"
      />
      <ul className="nav-surface pointer-events-auto relative mx-auto flex h-[68px] max-w-md items-center justify-between gap-1 rounded-full px-2.5">
        {items.map((it) => {
          const cls = it.main
            ? "grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition-transform active:scale-95"
            : it.active
              ? "nav-on flex h-12 min-w-0 items-center gap-2 rounded-full pl-3.5 pr-[18px] text-sm font-semibold"
              : "nav-idle grid h-12 w-12 shrink-0 place-items-center rounded-full transition-colors";
          const inner = (
            <>
              <Icon name={it.icon} size={22} className="shrink-0" />
              {it.active && !it.main ? (
                <span className="truncate">{it.label}</span>
              ) : (
                <span className="sr-only">{it.label}</span>
              )}
            </>
          );
          return (
            <li key={it.key || it.href || it.label} className={it.active && !it.main ? "min-w-0" : "shrink-0"}>
              {it.render ? (
                it.render(cls, inner)
              ) : it.href ? (
                <Link href={it.href} aria-current={it.active ? "page" : undefined} className={`${cls} no-underline`}>
                  {inner}
                </Link>
              ) : (
                <button type="button" onClick={it.onClick} className={cls}>
                  {inner}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
