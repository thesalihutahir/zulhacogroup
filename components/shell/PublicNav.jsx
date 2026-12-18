"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Icon, Button } from "@/components/ui/core";
import { Popover } from "@/components/ui/overlay";
import ThemeToggle from "@/components/theme/ThemeToggle";
import WorldLogo from "./WorldLogo";
import { useWorld } from "@/components/theme/WorldSync";
import { worldFromUrl, DIVISION_TABS, DIVISION_SHORT } from "@/lib/world";
import { useEscape, useFocusTrap, useLockScroll } from "@/lib/hooks";
import site from "@/lib/site.json";

const LINKS = [
  ["/portfolio", "Portfolio"],
  ["/about", "About"],
  ["/insights", "Insights"],
  ["/contact", "Contact"],
];
const MORE = [
  ["/careers", "Careers"],
  ["/track", "Track a request"],
  ["/account", "My account"],
  ["/faq", "FAQ"],
];
/** `hide` lists sections with nothing published yet (portfolio, insights, FAQ), so the menus don't lead to empty pages. */
const shown =
  (hide) =>
  ([h]) =>
    !hide.some((x) => h.startsWith(x));
const on = (p, h) => (h === "/" ? p === "/" : p === h || p.startsWith(h + "/"));
const tabHref = (world, h) => (h === "" ? `/divisions/${world}` : h.startsWith("#") ? `/divisions/${world}${h}` : h);

/** Full-screen menu: the four divisions as colour bands, then everything else. */
function Menu({ open, onClose, world, hide }) {
  const ref = useRef(null);
  useLockScroll(open);
  useEscape(onClose, open);
  useFocusTrap(ref, open);
  if (!open) return null;
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
      className="fixed inset-0 z-50 flex animate-fade-in flex-col overflow-y-auto overscroll-contain bg-page safe-t safe-b lg:hidden"
    >
      <div className="flex h-16 shrink-0 items-center justify-between px-4">
        <Link href="/" onClick={onClose} className="text-fg" aria-label="Zulhaco Group home">
          <WorldLogo className="h-9" />
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="grid h-11 w-11 place-items-center rounded-full bg-panel text-fg"
          aria-label="Close menu"
        >
          <Icon name="close" size={20} />
        </button>
      </div>
      <nav aria-label="Divisions" className="mt-2">
        {site.divisions.map((d, i) => (
          <Link
            key={d.slug}
            href={`/divisions/${d.slug}`}
            onClick={onClose}
            data-world={d.slug}
            aria-current={world === d.slug ? "page" : undefined}
            className="group flex animate-fade-up items-center gap-4 bg-band px-5 py-5 text-on-band no-underline"
            style={{ animationDelay: `${i * 45}ms` }}
          >
            <span className="flex-1">
              <span className="block text-2xl font-semibold tracking-tight">{DIVISION_SHORT[d.slug]}</span>
              <span className="mt-0.5 block text-sm text-on-band/75">{d.summary.split(" for ")[0]}</span>
            </span>
            <Icon name="arrow" size={22} className="transition-transform group-hover:translate-x-1" />
          </Link>
        ))}
      </nav>
      <nav aria-label="Site" className="grid grid-cols-2 gap-x-4 px-5 py-6">
        {[["/", "Zulhaco Group"], ...LINKS, ...MORE].filter(shown(hide)).map(([h, l]) => (
          <Link
            key={h}
            href={h}
            onClick={onClose}
            className="flex min-h-[48px] items-center border-b border-line text-[17px] font-medium text-fg no-underline"
          >
            {l}
          </Link>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-4 px-5 pb-6">
        <Button
          href={world === "aid" ? "/donate" : world ? `/request-quote?division=${world}` : "/request-quote"}
          onClick={onClose}
          block
          icon="arrow"
        >
          {world === "aid" ? "Donate" : "Request a Quote"}
        </Button>
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted">Appearance</span>
          <ThemeToggle />
        </div>
      </div>
    </div>
  );
}

/** Group pages: top bar and a menu (no bottom bar). Division pages: the division's own top bar and bottom bar. */
export default function PublicNav({ hide = [] }) {
  const path = usePathname() || "/";
  const world = useWorld(worldFromUrl(path)) || null;
  const div = world && DIVISION_TABS[world] ? world : null;
  const tabs = div ? DIVISION_TABS[div].filter((t) => shown(hide)([t[2]])) : [];
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);
  const home = div ? `/divisions/${div}` : "/";
  const quote = div === "aid" ? "/donate" : div ? `/request-quote?division=${div}` : "/request-quote";

  return (
    <>
      <header className="print:hidden sticky top-0 z-30 border-b border-line/70 bg-page/90 backdrop-blur-md safe-t">
        <div className="wrap flex h-16 items-center gap-3 lg:h-[76px] lg:gap-6">
          <Link
            href={home}
            className="flex items-center gap-3 text-fg no-underline"
            aria-label={div ? `Zulhaco ${DIVISION_SHORT[div]} home` : "Zulhaco Group home"}
          >
            <WorldLogo
              world={div || "group"}
              className="h-9 lg:h-11"
              label={div ? `Zulhaco ${DIVISION_SHORT[div]}` : "Zulhaco Group"}
            />
            {div && (
              <span className="text-[15px] font-semibold leading-tight tracking-tight">
                Zulhaco
                <br />
                {DIVISION_SHORT[div]}
              </span>
            )}
          </Link>

          {/* Desktop links */}
          <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">
            {div ? (
              <>
                {DIVISION_TABS[div]
                  .filter((t) => !t[3] && t[2] !== "" && shown(hide)([t[2]]))
                  .map(([, l, h]) => (
                    <Link
                      key={l}
                      href={tabHref(div, h)}
                      className="flex min-h-[44px] items-center rounded-xl px-4 font-medium no-underline transition hover:bg-panel"
                    >
                      {l}
                    </Link>
                  ))}
                <Link
                  href="/"
                  className="ml-auto flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm text-muted no-underline transition hover:bg-panel hover:text-fg"
                >
                  <Icon name="left" size={14} />
                  Zulhaco Group
                </Link>
              </>
            ) : (
              <>
                <Popover
                  className="w-[24rem] overflow-hidden !p-0"
                  trigger={({ toggle, open }) => (
                    <button
                      type="button"
                      onClick={toggle}
                      aria-expanded={open}
                      className={`flex min-h-[44px] items-center gap-1 rounded-xl px-4 font-medium transition hover:bg-panel ${path.startsWith("/divisions") ? "text-link" : ""}`}
                    >
                      Divisions
                      <Icon name="down" size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
                    </button>
                  )}
                >
                  {({ close }) => (
                    <div>
                      {site.divisions.map((d) => (
                        <Link
                          key={d.slug}
                          href={`/divisions/${d.slug}`}
                          onClick={close}
                          data-world={d.slug}
                          className="flex items-center gap-3 bg-band px-5 py-4 text-on-band no-underline transition hover:brightness-110"
                        >
                          <span className="flex-1">
                            <span className="block font-semibold">{d.name}</span>
                            <span className="block text-sm text-on-band/75">{d.summary.split(" for ")[0]}</span>
                          </span>
                          <Icon name="arrow" size={18} />
                        </Link>
                      ))}
                    </div>
                  )}
                </Popover>
                {LINKS.filter(shown(hide)).map(([h, l]) => (
                  <Link
                    key={h}
                    href={h}
                    aria-current={on(path, h) ? "page" : undefined}
                    className={`flex min-h-[44px] items-center rounded-xl px-4 font-medium no-underline transition hover:bg-panel ${on(path, h) ? "text-link" : ""}`}
                  >
                    {l}
                  </Link>
                ))}
                <span className="flex-1" />
                <Link href="/track" className="px-2 text-sm font-medium no-underline hover:underline">
                  Track
                </Link>
                <Link href="/account" className="px-2 text-sm font-medium no-underline hover:underline">
                  Account
                </Link>
              </>
            )}
          </nav>
          <div className="hidden lg:block">
            <ThemeToggle compact />
          </div>
          <Button href={quote} size="sm" className="ml-auto hidden lg:ml-0 lg:inline-flex">
            {div === "aid" ? "Donate" : "Request a Quote"}
          </Button>

          {/* Phone and tablet */}
          <div className="ml-auto flex items-center gap-2 lg:hidden">
            {!div && (
              <Link
                href="/request-quote"
                className="hidden min-h-[40px] items-center rounded-full bg-primary px-4 text-sm font-semibold text-on-primary no-underline sm:inline-flex"
              >
                Request a Quote
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMenu(true)}
              aria-expanded={menu}
              className="flex h-11 items-center gap-2 rounded-full bg-panel pl-4 pr-3 text-sm font-semibold text-fg"
            >
              Menu
              <Icon name="menu" size={20} />
            </button>
          </div>
        </div>
      </header>

      {/* Bottom bar: only inside a division, phones and tablets */}
      {div && (
        <nav
          aria-label={`Zulhaco ${DIVISION_SHORT[div]}`}
          className="print:hidden fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 backdrop-blur-md safe-b lg:hidden"
        >
          <div
            className="mx-auto grid max-w-xl items-end px-2 pt-1.5"
            style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
          >
            {tabs.map(([icon, label, h, main]) => {
              const href = tabHref(div, h);
              const active =
                h === "" ? path === `/divisions/${div}` : !h.startsWith("#") && on(path, href.split("?")[0]);
              return main ? (
                <Link
                  key={label}
                  href={href}
                  className="flex flex-col items-center gap-0.5 pb-1.5 text-[11px] font-semibold text-fg no-underline"
                >
                  <span className="-mt-6 grid h-14 w-14 place-items-center rounded-full bg-primary text-on-primary shadow-md ring-4 ring-page transition active:scale-95">
                    <Icon name={icon} size={26} />
                  </span>
                  {label}
                </Link>
              ) : (
                <Link
                  key={label}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium no-underline transition ${active ? "text-link" : "text-muted"}`}
                >
                  <Icon name={icon} size={22} />
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
      <Menu open={menu} onClose={() => setMenu(false)} world={div} hide={hide} />
    </>
  );
}
