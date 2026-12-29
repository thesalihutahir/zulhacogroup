"use client";
import Link from "@/components/ui/Link";
import { usePathname } from "@/lib/navigation";
import { Icon } from "@/components/ui/core";
import NotificationBell from "./NotificationBell";
import { useShell } from "./shell-context";
import { parentOf } from "@/lib/nav";

const ROUND =
  "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-card text-fg no-underline shadow-sm transition-transform duration-200 ease-out active:scale-90";
const TOOLS = {
  scan: { icon: "qr", label: "Hand over a job", href: "/admin/scan" },
  updates: { icon: "bell", label: "Notifications", href: "/account/updates", always: true },
};

/**
 * The top of every admin and client account page (approved 27 Dec 2026).
 * Phone: the menu button (main screens) or a back button, round buttons on the right, then the title.
 * Computer: the title, search, notifications and the page's main button in one line.
 * `action` holds Buttons with icons: on phones they become round icon buttons. `tools` are phone-only round buttons:
 * "search", "scan", "bell", and "updates" for customers. `dot`: something new behind the updates button. `backOnWide`: the back button on computers too. `search`: this page's own search there, in place of the one for everything. `close` shows a cross instead of the back arrow, for a finished step such as a receipt.
 */
export default function PageHead({
  title,
  sub,
  back,
  action,
  tools = [],
  dot = false,
  close = false,
  centered = false,
  backOnWide = false,
  search,
}) {
  const path = usePathname() || "/admin",
    shell = useShell();
  const up = back === undefined ? parentOf(path) : back;
  const onUp = typeof up === "function" ? up : null;
  return (
    <header className="page-head print:hidden">
      <div className="ph-nav lg:hidden">
        {onUp ? (
          <button type="button" onClick={onUp} aria-label={close ? "Close" : "Back"} className={ROUND}>
            <Icon name={close ? "close" : "left"} size={20} />
          </button>
        ) : up ? (
          <Link href={up} aria-label={close ? "Close" : "Back"} className={ROUND}>
            <Icon name={close ? "close" : "left"} size={20} />
          </Link>
        ) : (
          shell?.openMenu && (
            <button
              ref={shell.menuBtn}
              type="button"
              onClick={shell.openMenu}
              aria-label="Open menu"
              aria-expanded={!!shell.menuOpen}
              className={ROUND}
            >
              <Icon name="menu" size={20} />
            </button>
          )
        )}
      </div>
      {backOnWide && typeof up === "string" && (
        <Link href={up} aria-label="Back" className={`hidden lg:grid ${ROUND}`}>
          <Icon name="left" size={20} />
        </Link>
      )}
      {title && (
        <div className={`ph-title ${centered ? "sr-only" : ""}`}>
          <h1 className="!text-[30px] !font-bold !leading-[1.05] !tracking-[-0.035em] [text-wrap:balance] lg:!text-[32px]">
            {title}
          </h1>
          {sub && <p className="mt-1.5 max-w-2xl text-base text-muted">{sub}</p>}
        </div>
      )}
      <div className="ph-act">
        {search}
        {!search && shell?.openSearch && (
          <button
            type="button"
            onClick={shell?.openSearch}
            className="hidden h-11 w-[200px] items-center gap-2.5 rounded-full bg-card px-[18px] text-left text-[15px] text-muted shadow-sm transition-shadow hover:shadow-md lg:flex xl:w-[260px]"
          >
            <Icon name="search" size={18} />
            Search
          </button>
        )}
        {tools.includes("search") && (
          <button type="button" onClick={shell?.openSearch} aria-label="Search" className={`${ROUND} lg:hidden`}>
            <Icon name="search" size={20} />
          </button>
        )}
        {tools
          .filter((t) => TOOLS[t])
          .map((t) => (
            <Link
              key={t}
              href={TOOLS[t].href}
              aria-label={TOOLS[t].label}
              className={`relative ${ROUND} ${TOOLS[t].always ? "" : "lg:hidden"}`}
            >
              <Icon name={TOOLS[t].icon} size={20} />
              {t === "updates" && dot && (
                <span className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-danger-solid ring-2 ring-card" />
              )}
            </Link>
          ))}
        {shell?.inbox && (
          <div className={tools.includes("bell") ? "" : "hidden lg:block"}>
            <NotificationBell inbox={shell.inbox} className={ROUND} />
          </div>
        )}
        {action && <div className="ph-main">{action}</div>}
      </div>
    </header>
  );
}
