"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/core";
import { Modal } from "@/components/ui/overlay";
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

/** Which side-panel section a page belongs to (desktop), like the admin's hubs. */
function sectionOf(path, div, account, hide) {
  if (account) return "account";
  if (div || path === "/divisions" || path.startsWith("/divisions/")) return "divisions";
  if ([...MORE_LINKS, ...LEGAL_LINKS].some(([h]) => isActive(path, h))) return "more";
  return null;
}

const ACCOUNT_PAGES = [
  ["/account", "Home", "home"],
  ["/account/jobs", "Jobs", "box"],
  ["/account/payments", "Payments", "wallet"],
  ["/account/profile", "Profile", "user"],
  ["/request-quote", "New request", "plus"],
  ["/track", "Track a job", "truck"],
];

function PanelLink({ href, label, icon, active, world, onClick }) {
  return (
    <li>
      <Link
        href={href}
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-[15px] no-underline transition-colors ${active ? "bg-tint font-medium text-link" : "text-fg hover:bg-tint"}`}
      >
        {world ? <WorldLogo world={world} className="h-5" label="" /> : <Icon name={icon} size={18} />}
        {label}
      </Link>
    </li>
  );
}

/** Desktop side panel: the pages of the current section (as in the admin). */
function SidePanel({ section, path, div, hide, contact }) {
  let title, links;
  if (section === "account") {
    title = "My account";
    links = ACCOUNT_PAGES.map(([h, l, i]) => ({ href: h, label: l, icon: i }));
  } else if (section === "divisions") {
    title = div ? DIVISION_SHORT[div] : "Divisions";
    links = [
      ...(div
        ? [
            { href: `/divisions/${div}`, label: "Overview", icon: "home" },
            { href: `/divisions/${div}#services`, label: "Services", icon: "list" },
            div === "aid"
              ? { href: "/donate", label: "Donate", icon: "heart" }
              : { href: `/request-quote?division=${div}`, label: "Request a quote", icon: "plus" },
            { href: `/track?division=${div}`, label: "Track a job", icon: "truck" },
          ]
        : [{ href: "/divisions", label: "All divisions", icon: "grid" }]),
      ...site.divisions
        .filter((d) => d.slug !== div)
        .map((d) => ({
          href: `/divisions/${d.slug}`,
          label: DIVISION_SHORT[d.slug],
          world: d.slug,
          heading: div ? "Other divisions" : null,
        })),
    ];
  } else {
    title = "More";
    links = MORE_LINKS.filter(([h]) => visible(hide)(h)).map(([h, l, i]) => ({ href: h, label: l, icon: i }));
  }
  let lastHeading = null;
  return (
    <aside
      aria-label={`${title} pages`}
      className="fixed bottom-3 left-[108px] top-3 z-20 hidden w-[220px] flex-col overflow-y-auto rounded-[24px] bg-card p-3 shadow-sm print:hidden lg:flex"
    >
      <p className="px-3 pb-2 pt-1 text-[17px] font-semibold">{title}</p>
      <ul className="grid gap-0.5">
        {links.map((l) => {
          const h = l.heading && l.heading !== lastHeading ? l.heading : null;
          if (h) lastHeading = h;
          return [
            h && (
              <li key={"h-" + h} className="px-3 pb-1 pt-4 text-xs font-medium text-muted">
                {h}
              </li>
            ),
            <PanelLink key={l.href} {...l} active={isActive(path, l.href)} />,
          ];
        })}
      </ul>
      {section === "more" && (
        <>
          {contact?.whatsapp && (
            <a
              href={contact.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-[15px] text-fg no-underline hover:bg-tint"
            >
              <Icon name="whatsapp" size={18} />
              Chat on WhatsApp
            </a>
          )}
          <nav aria-label="Legal" className="mt-3 flex flex-wrap gap-x-3 gap-y-1 px-3 text-sm">
            {LEGAL_LINKS.map(([h, l]) => (
              <Link
                key={h}
                href={h}
                aria-current={isActive(path, h) ? "page" : undefined}
                className={`no-underline hover:text-fg ${isActive(path, h) ? "text-fg" : "text-muted"}`}
              >
                {l}
              </Link>
            ))}
          </nav>
        </>
      )}
      <div className="mt-auto flex items-center justify-between gap-2 rounded-xl bg-tint/60 px-3 py-2">
        <span className="text-xs text-muted">Theme</span>
        <ThemeToggle compact />
      </div>
    </aside>
  );
}

/** App navigation for the public site and client account, built like the admin's:
 *  phone: top bar + bottom bar with a raised centre action;
 *  tablet and desktop: a floating icon rail, plus (desktop) a side panel with the current section's pages.
 *  Inside a division everything follows the division's colour world. */
export default function PublicNav({ hide = [], contact, children }) {
  const path = usePathname() || "/";
  const world = useWorld(worldFromUrl(path)) || null;
  const div = world && DIVISION_SHORT[world] ? world : null;
  const account = path.startsWith("/account") && !/^\/account\/(login|verify)/.test(path);
  const tabs = account ? ACCOUNT_TABS : div ? divisionTabs(div) : GROUP_TABS;
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]);
  const home = div ? `/divisions/${div}` : "/";
  const section = sectionOf(path, div, account, hide);
  const railActive = (href, label) =>
    label === "Divisions"
      ? section === "divisions"
      : label === "Account"
        ? section === "account"
        : isActive(path, href);

  return (
    <div
      className={`min-h-screen pb-[calc(80px+env(safe-area-inset-bottom))] [--tabbar:80px] sm:pb-0 sm:pl-[100px] sm:[--tabbar:0px] print:pl-0 ${section ? "lg:pl-[340px]" : "lg:pl-[108px]"}`}
    >
      {/* Phone top bar */}
      <header className="print:hidden sticky top-0 z-30 bg-canvas/90 backdrop-blur-md safe-t sm:hidden">
        <div className="wrap flex h-16 items-center gap-2">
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
              className="ml-1 flex min-h-[36px] items-center gap-1 rounded-full bg-card px-3 text-[13px] text-muted no-underline shadow-sm"
            >
              <Icon name="left" size={12} />
              Group
            </Link>
          )}
          <div className="ml-auto flex items-center gap-1">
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

      {/* Floating rail (tablet and desktop) */}
      <nav
        aria-label={account ? "My account" : div ? `Zulhaco ${DIVISION_SHORT[div]}` : "Zulhaco Group"}
        className="no-scrollbar fixed bottom-3 left-3 top-3 z-30 hidden w-[76px] flex-col items-center gap-1 overflow-y-auto rounded-[28px] bg-card py-4 shadow-md print:hidden sm:flex lg:w-[84px]"
      >
        <Link
          href={home}
          aria-label={div ? `Zulhaco ${DIVISION_SHORT[div]} home` : "Zulhaco Group home"}
          className="mb-3 grid place-items-center text-fg no-underline"
        >
          <WorldLogo world={div || "group"} className="h-9" label="" />
        </Link>
        {tabs.map(([icon, label, href, isMain]) =>
          isMain ? (
            <Link
              key={label}
              href={href}
              className="my-1 flex w-[64px] flex-col items-center gap-1 text-[11px] font-semibold text-fg no-underline"
            >
              <span className="grid h-12 w-12 place-items-center rounded-full bg-primary text-on-primary shadow-md transition-transform active:scale-95">
                <Icon name={icon} size={24} />
              </span>
              {label}
            </Link>
          ) : (
            <Link
              key={label}
              href={href}
              aria-current={railActive(href, label) ? "page" : undefined}
              className={`flex w-[64px] flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-medium no-underline transition-colors ${railActive(href, label) ? "bg-band text-on-band" : "text-muted hover:bg-tint hover:text-fg"}`}
            >
              <Icon name={icon} size={22} />
              {label}
            </Link>
          )
        )}
        <button
          type="button"
          onClick={() => setMore(true)}
          aria-expanded={more}
          className={`flex w-[64px] flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-medium transition-colors ${section === "more" ? "bg-band text-on-band" : "text-muted hover:bg-tint hover:text-fg"}`}
        >
          <Icon name="more" size={22} />
          More
        </button>
        <div className="mt-auto flex flex-col items-center gap-1 pt-3">
          {div && (
            <Link
              href="/"
              title="Zulhaco Group"
              className="flex w-[64px] flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-medium text-muted no-underline hover:bg-tint hover:text-fg"
            >
              <Icon name="left" size={20} />
              Group
            </Link>
          )}
          {contact?.whatsapp && (
            <a
              href={contact.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat on WhatsApp"
              title="Chat on WhatsApp"
              className="grid h-11 w-11 place-items-center rounded-full text-fg transition-colors hover:bg-tint"
            >
              <Icon name="whatsapp" size={21} />
            </a>
          )}
        </div>
      </nav>

      {section && <SidePanel section={section} path={path} div={div} hide={hide} contact={contact} />}

      {/* Phone bottom bar */}
      <nav
        aria-label={account ? "My account" : div ? `Zulhaco ${DIVISION_SHORT[div]}` : "Zulhaco Group"}
        className="print:hidden fixed inset-x-0 bottom-0 z-40 bg-card/95 shadow-[0_-1px_0_rgb(var(--c-line)/0.7)] backdrop-blur-md safe-b sm:hidden"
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
      {children}
    </div>
  );
}
