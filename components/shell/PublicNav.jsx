"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, Button } from "@/components/ui/core";
import { Popover } from "@/components/ui/overlay";
import ThemeToggle from "@/components/theme/ThemeToggle";

const DIVS = [["prints", "Zulhaco Prints", "Branding and print production"], ["multimedia", "Zulhaco Multimedia", "Photo, video and design"], ["apparel", "Zulhaco Apparel", "Tailoring and uniforms"], ["aid", "Zulhaco Aid", "Community and education"]];
const TABS = [["/", "Home", "home"], ["/divisions", "Divisions", "grid"], ["/request-quote", "Quote", "quote"], ["/track", "Track", "search"], ["/account", "Account", "user"]];
const RAIL = [["/", "Home", "home"], ["/divisions", "Divisions", "grid"], ["/portfolio", "Work", "image"], ["/about", "About", "info"], ["/track", "Track", "search"], ["/account", "Account", "user"]];
const TOP = [["/portfolio", "Portfolio"], ["/about", "About"], ["/insights", "Insights"], ["/contact", "Contact"]];
const on = (p, h) => (h === "/" ? p === "/" : p === h || p.startsWith(h + "/"));

export default function PublicNav() {
  const path = usePathname() || "/";
  return (
    <>
      {/* Phone: slim top bar + bottom tab bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-page/90 px-4 backdrop-blur safe-t print:hidden sm:hidden">
        <Link href="/" aria-label="Zulhaco Group home"><img src="/brand/logo-group.svg" alt="Zulhaco Group" className="h-9 w-auto" /></Link>
        <ThemeToggle compact />
      </header>
      <nav aria-label="Main" className="print:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-end border-t border-line bg-card/95 px-2 pt-1.5 backdrop-blur safe-b sm:hidden">
        {TABS.map(([h, label, icon]) => h === "/request-quote" ? (
          <Link key={h} href={h} className="flex flex-col items-center gap-0.5 pb-1.5 text-[11px] no-underline"><span className="-mt-6 grid h-14 w-14 place-items-center rounded-full bg-primary text-on-primary shadow-md transition active:scale-95"><Icon name={icon} size={26} /></span>{label}</Link>
        ) : (
          <Link key={h} href={h} aria-current={on(path, h) ? "page" : undefined} className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] no-underline transition ${on(path, h) ? "text-link" : "text-muted"}`}><Icon name={icon} size={22} />{label}</Link>
        ))}
      </nav>

      {/* Tablet: side rail */}
      <nav aria-label="Main" className="print:hidden fixed inset-y-0 left-0 z-30 hidden w-[84px] flex-col items-center gap-1 border-r border-line bg-card py-4 sm:flex lg:hidden">
        <Link href="/" aria-label="Zulhaco Group home" className="mb-3"><img src="/brand/logo-group.svg" alt="Zulhaco Group" className="h-10 w-auto" /></Link>
        {RAIL.map(([h, label, icon]) => (
          <Link key={h} href={h} aria-current={on(path, h) ? "page" : undefined} className={`flex w-[68px] flex-col items-center gap-1 rounded-xl py-2 text-[11px] no-underline transition ${on(path, h) ? "bg-tint text-link" : "text-muted hover:bg-panel"}`}><Icon name={icon} size={22} />{label}</Link>))}
        <Link href="/request-quote" className="mt-3 grid w-[68px] place-items-center gap-1 rounded-xl bg-primary py-2.5 text-[11px] text-on-primary no-underline"><Icon name="quote" size={22} />Quote</Link>
        <div className="mt-auto"><ThemeToggle compact className="!flex-col" /></div>
      </nav>

      {/* Desktop: top bar with a divisions panel */}
      <header className="print:hidden sticky top-0 z-30 hidden border-b border-line bg-page/90 backdrop-blur lg:block">
        <div className="wrap flex h-[76px] items-center gap-8">
          <Link href="/" aria-label="Zulhaco Group home"><img src="/brand/logo-group.svg" alt="Zulhaco Group" className="h-11 w-auto" /></Link>
          <nav aria-label="Main" className="flex flex-1 items-center gap-1">
            <Popover className="w-[26rem] p-2" trigger={({ toggle, open }) => (<button type="button" onClick={toggle} aria-expanded={open} className={`flex min-h-[44px] items-center gap-1 rounded-xl px-4 transition hover:bg-panel ${path.startsWith("/divisions") ? "text-link" : ""}`}>Divisions<Icon name="down" size={16} className={`transition-transform ${open ? "rotate-180" : ""}`} /></button>)}>
              {({ close }) => (<div className="grid gap-1">{DIVS.map(([s, n, d]) => (<Link key={s} href={`/divisions/${s}`} onClick={close} data-world={s} className="flex items-center gap-3 rounded-xl p-3 no-underline transition hover:bg-panel"><span className="h-10 w-1.5 rounded-full bg-primary" /><span><span className="block">{n}</span><span className="block text-sm text-muted">{d}</span></span></Link>))}</div>)}
            </Popover>
            {TOP.map(([h, l]) => <Link key={h} href={h} aria-current={on(path, h) ? "page" : undefined} className={`flex min-h-[44px] items-center rounded-xl px-4 no-underline transition hover:bg-panel ${on(path, h) ? "text-link" : ""}`}>{l}</Link>)}
          </nav>
          <Link href="/track" className="px-3 no-underline hover:underline">Track</Link>
          <Link href="/account" className="px-3 no-underline hover:underline">Account</Link>
          <ThemeToggle />
          <Button href="/request-quote" size="sm">Request a Quote</Button>
        </div>
      </header>
    </>
  );
}
