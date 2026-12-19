"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Icon, Button } from "@/components/ui/core";
import { Modal, Popover } from "@/components/ui/overlay";
import ThemeToggle from "@/components/theme/ThemeToggle";
import WorldLogo from "./WorldLogo";
import { useWorld } from "@/components/theme/WorldSync";
import { worldFromUrl, DIVISION_SHORT } from "@/lib/world";
import { GROUP_TABS, ACCOUNT_TABS, MORE_LINKS, LEGAL_LINKS, divisionTabs, isActive } from "@/lib/app-nav";
import site from "@/lib/site.json";

/** `hide` lists sections with nothing published yet (portfolio, insights, FAQ), so menus never lead to empty pages. */
const visible = (hide) => (href) => !hide.some((x) => href.startsWith(x));

function MoreList({ hide, contact, onPick }) {
  return (
    <div className="grid gap-4">
      <nav aria-label="Divisions">
        <ul className="grid grid-cols-2 gap-2">
          {site.divisions.map((d) => (
            <li key={d.slug}>
              <Link
                href={`/divisions/${d.slug}`}
                onClick={onPick}
                data-world={d.slug}
                className="flex min-h-[64px] items-center gap-2 rounded-row bg-band px-3 text-on-band no-underline"
              >
                <WorldLogo world={d.slug} className="h-7" label="" />
                <span className="font-semibold">{DIVISION_SHORT[d.slug]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <nav aria-label="More">
        <ul className="grid gap-1">
          {MORE_LINKS.filter(([h]) => visible(hide)(h)).map(([h, l, icon]) => (
            <li key={h}>
              <Link
                href={h}
                onClick={onPick}
                className="flex min-h-[48px] items-center gap-3 rounded-row px-2 text-fg no-underline hover:bg-tint"
              >
                <Icon name={icon} size={20} className="text-muted" />
                {l}
              </Link>
            </li>
          ))}
          {contact?.whatsapp && (
            <li>
              <a
                href={contact.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[48px] items-center gap-3 rounded-row px-2 text-fg no-underline hover:bg-tint"
              >
                <Icon name="whatsapp" size={20} className="text-muted" />
                Chat on WhatsApp
              </a>
            </li>
          )}
        </ul>
      </nav>
      <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-1 px-2 text-sm">
        {LEGAL_LINKS.map(([h, l]) => (
          <Link key={h} href={h} onClick={onPick} className="text-muted no-underline hover:text-fg">
            {l}
          </Link>
        ))}
      </nav>
      <div className="flex items-center justify-between rounded-row bg-tint px-3 py-2">
        <span className="text-sm text-muted">Appearance</span>
        <ThemeToggle compact />
      </div>
    </div>
  );
}

/** App navigation for the public site and client account: top bar, phone bottom bar with a raised centre action,
 *  slim desktop top bar. Inside a division everything follows the division's colour world. */
export default function PublicNav({ hide = [], contact }) {
  const path = usePathname() || "/";
  const world = useWorld(worldFromUrl(path)) || null;
  const div = world && DIVISION_SHORT[world] ? world : null;
  const account = path.startsWith("/account") && !/^\/account\/(login|verify)/.test(path);
  const tabs = account ? ACCOUNT_TABS : div ? divisionTabs(div) : GROUP_TABS;
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]);
  const home = div ? `/divisions/${div}` : "/";
  const main = tabs.find((t) => t[3]);

  return (
    <>
      <header className="print:hidden sticky top-0 z-30 bg-canvas/90 backdrop-blur-md safe-t">
        <div className="wrap flex h-16 items-center gap-2 lg:h-[72px] lg:gap-4">
          <Link
            href={home}
            className="flex min-h-[44px] items-center gap-2.5 text-fg no-underline"
            aria-label={div ? `Zulhaco ${DIVISION_SHORT[div]} home` : "Zulhaco Group home"}
          >
            <WorldLogo world={div || "group"} className="h-9" label="" />
            {div && <span className="text-[15px] font-semibold tracking-tight">{DIVISION_SHORT[div]}</span>}
          </Link>
          {div && (
            <Link
              href="/"
              className="ml-1 flex min-h-[36px] items-center gap-1 rounded-full bg-card px-3 text-[13px] text-muted no-underline shadow-sm lg:hidden"
            >
              <Icon name="left" size={12} />
              Group
            </Link>
          )}

          {/* Desktop: the same destinations as text, plus More */}
          <nav aria-label="Main" className="ml-4 hidden flex-1 items-center gap-1 lg:flex">
            {tabs
              .filter((t) => !t[3])
              .map(([, label, href]) => (
                <Link
                  key={label}
                  href={href}
                  aria-current={isActive(path, href) ? "page" : undefined}
                  className={`flex min-h-[40px] items-center rounded-full px-4 text-[15px] font-medium no-underline transition-colors ${isActive(path, href) ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg"}`}
                >
                  {label}
                </Link>
              ))}
            <Popover
              align="start"
              className="w-[22rem] p-4"
              trigger={({ toggle, open }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-expanded={open}
                  className="flex min-h-[40px] items-center gap-1 rounded-full px-4 text-[15px] font-medium text-muted transition-colors hover:text-fg"
                >
                  More
                  <Icon name="down" size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
                </button>
              )}
            >
              {({ close }) => <MoreList hide={hide} contact={contact} onPick={close} />}
            </Popover>
            {div && (
              <Link
                href="/"
                className="ml-auto flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm text-muted no-underline hover:text-fg"
              >
                <Icon name="left" size={14} />
                Zulhaco Group
              </Link>
            )}
          </nav>
          {main && (
            <Button href={main[2]} size="sm" icon={main[0]} className="hidden lg:inline-flex">
              {main[1] === "Request" || main[1] === "New" ? "Request a quote" : main[1]}
            </Button>
          )}

          <div className="ml-auto flex items-center gap-1 lg:hidden">
            {contact?.whatsapp && (
              <a
                href={contact.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chat on WhatsApp"
                className="grid h-11 w-11 place-items-center rounded-full bg-card text-fg shadow-sm"
              >
                <Icon name="whatsapp" size={20} />
              </a>
            )}
            <button
              type="button"
              onClick={() => setMore(true)}
              aria-expanded={more}
              aria-label="More"
              className="grid h-11 w-11 place-items-center rounded-full bg-card text-fg shadow-sm"
            >
              <Icon name="more" size={20} />
            </button>
          </div>
        </div>
      </header>

      {/* Phone and tablet bottom bar */}
      <nav
        aria-label={account ? "My account" : div ? `Zulhaco ${DIVISION_SHORT[div]}` : "Zulhaco Group"}
        className="print:hidden fixed inset-x-0 bottom-0 z-40 bg-card/95 shadow-[0_-1px_0_rgb(var(--c-line)/0.7)] backdrop-blur-md safe-b lg:hidden"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-5 items-end px-1 pt-1">
          {tabs.map(([icon, label, href, isMain]) => {
            const active = isActive(path, href);
            return (
              <li key={label}>
                {isMain ? (
                  <Link
                    href={href}
                    className="flex flex-col items-center gap-0.5 pb-1.5 text-[11px] font-semibold text-fg no-underline"
                  >
                    <span className="-mt-5 grid h-14 w-14 place-items-center rounded-full bg-primary text-on-primary shadow-md ring-4 ring-card transition-transform active:scale-95">
                      <Icon name={icon} size={26} />
                    </span>
                    {label}
                  </Link>
                ) : (
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium no-underline transition-colors ${active ? "text-fg" : "text-muted"}`}
                  >
                    <span
                      className={`grid h-8 w-12 place-items-center rounded-full transition-colors ${active ? "bg-tint text-link" : ""}`}
                    >
                      <Icon name={icon} size={22} />
                    </span>
                    {label}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <Modal open={more} onClose={() => setMore(false)} title="Menu" size="sm">
        <MoreList hide={hide} contact={contact} onPick={() => setMore(false)} />
      </Modal>
    </>
  );
}
