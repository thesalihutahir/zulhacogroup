"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/core";
import { Modal } from "@/components/ui/overlay";
import ThemeToggle from "@/components/theme/ThemeToggle";
import WorldLogo from "./WorldLogo";
import { DIVISION_SHORT } from "@/lib/world";
import { LEGAL_LINKS, isActive } from "@/lib/app-nav";
import site from "@/lib/site.json";

/* The public website's own chrome (23 Dec 2026, founders' minimal samples): Menu button, centred logo and round
   buttons on top; a short quiet footer. The pill nav bar belongs to the signed-in account and the admin only. */

/** Header links. Sections with nothing published (`hide`) are left out. */
export const SITE_LINKS = [
  ["/", "Home"],
  ["/services", "Services"],
  ["/about", "About"],
  ["/portfolio", "Our work"],
  ["/contact", "Contact"],
];
const COMPANY_LINKS = [
  ["/about", "About"],
  ["/portfolio", "Our work"],
  ["/insights", "Insights"],
  ["/careers", "Careers"],
  ["/faq", "Questions"],
  ["/contact", "Contact"],
];
const shown = (hide) => (l) => !hide.some((x) => l[0].startsWith(x));
const current = (path, href) =>
  href === "/services" ? path === "/services" || path.startsWith("/divisions") : isActive(path, href);

export function SiteHeader({ path, div, hide = [] }) {
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => setMenu(false), [path]);
  // On the homepage the header sits over the photo until the visitor scrolls.
  const overlay = path === "/";
  useEffect(() => {
    if (!overlay) return;
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [overlay]);
  const clear = overlay && !scrolled;
  const links = SITE_LINKS.filter(shown(hide));
  const quote = div && div !== "aid" ? `/request-quote?division=${div}` : div === "aid" ? "/donate" : "/request-quote";
  const round = `grid h-11 w-11 place-items-center rounded-full transition-colors ${clear ? "bg-white/90 text-[rgb(12_29_50)] hover:bg-white" : "bg-card text-fg shadow-sm hover:bg-tint"}`;
  return (
    <>
      <header
        data-world={clear ? "group" : undefined}
        className={`${overlay ? "fixed" : "sticky"} inset-x-0 top-0 z-40 safe-t transition-colors duration-300 print:hidden ${clear ? "bg-transparent text-on-band" : "border-b border-line/60 bg-page/90 text-fg backdrop-blur-md"}`}
      >
        <div className="wrap grid h-[72px] grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div>
            <button
              type="button"
              onClick={() => setMenu(true)}
              aria-expanded={menu}
              className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-bold uppercase tracking-[0.08em] transition-colors ${clear ? "bg-white/90 text-[rgb(12_29_50)] hover:bg-white" : "bg-card text-fg shadow-sm hover:bg-tint"}`}
            >
              <Icon name="menu" size={18} />
              Menu
            </button>
          </div>
          <Link
            href={div ? `/divisions/${div}` : "/"}
            aria-label={div ? `Zulhaco ${DIVISION_SHORT[div]} home` : "Zulhaco Group home"}
            className="flex min-h-[44px] items-center gap-2.5 text-current no-underline"
          >
            <WorldLogo world={div || "group"} className="h-10" label="" />
            {div && (
              <span className="hidden text-base font-semibold tracking-tight sm:inline">{DIVISION_SHORT[div]}</span>
            )}
          </Link>
          <div className="flex items-center justify-end gap-2">
            <Link
              href={quote}
              className={`${round} !hidden !w-auto px-5 text-[15px] font-semibold no-underline sm:!inline-flex sm:items-center`}
            >
              {div === "aid" ? "Donate" : "Request a quote"}
            </Link>
            <Link href="/account" aria-label="Sign in" title="Sign in" className={round}>
              <Icon name="user" size={20} />
            </Link>
          </div>
        </div>
      </header>
      <Modal open={menu} onClose={() => setMenu(false)} title="Menu" size="sm">
        <nav aria-label="Menu" className="grid gap-5">
          <ul className="grid">
            {links.map(([h, l]) => (
              <li key={h}>
                <Link
                  href={h}
                  onClick={() => setMenu(false)}
                  aria-current={current(path, h) ? "page" : undefined}
                  className={`flex min-h-[52px] items-center justify-between border-b border-line/70 text-lg no-underline ${current(path, h) ? "font-semibold text-fg" : "text-fg"}`}
                >
                  {l}
                  <Icon name="right" size={16} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
          <div>
            <p className="mb-2 text-sm font-medium text-muted">Our divisions</p>
            <ul className="grid grid-cols-2 gap-2">
              {site.divisions.map((d) => (
                <li key={d.slug}>
                  <Link
                    href={`/divisions/${d.slug}`}
                    onClick={() => setMenu(false)}
                    data-world={d.slug}
                    className="flex min-h-[52px] items-center gap-2 rounded-row bg-band px-3 text-on-band no-underline"
                  >
                    <WorldLogo world={d.slug} className="h-6" label="" />
                    <span className="font-semibold">{DIVISION_SHORT[d.slug]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <Link
            href={quote}
            onClick={() => setMenu(false)}
            className="flex min-h-[50px] items-center justify-center rounded-full bg-primary font-semibold text-on-primary no-underline"
          >
            {div === "aid" ? "Donate" : "Request a quote"}
          </Link>
          <Link
            href="/account"
            onClick={() => setMenu(false)}
            className="-mt-2 flex min-h-[50px] items-center justify-center gap-2 rounded-full border-2 border-line font-semibold text-fg no-underline"
          >
            <Icon name="user" size={18} />
            Sign in to your account
          </Link>
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Appearance</span>
            <ThemeToggle compact />
          </div>
        </nav>
      </Modal>
    </>
  );
}

const SOCIAL = [
  ["instagram", "Instagram"],
  ["facebook", "Facebook"],
  ["x", "X"],
  ["linkedin", "LinkedIn"],
];

/** A short, quiet footer (founders' sample, 23 Dec 2026): company line, a few links, round contact icons. */
export function SiteFooter({ hide = [], contact = {} }) {
  const c = site.company;
  const icons = [
    contact.phones?.[0] && ["phone", "Call us", `tel:${contact.phones[0]}`],
    contact.whatsapp && ["whatsapp", "WhatsApp", contact.whatsapp],
    contact.email && ["mail", "Email", `mailto:${contact.email}`],
    ...SOCIAL.filter(([k]) => contact.social?.[k]).map(([k, l]) => [k, l, contact.social[k]]),
  ].filter(Boolean);
  const links = [["/services", "Services"], ...COMPANY_LINKS.filter(shown(hide)), ...LEGAL_LINKS];
  return (
    <footer data-world="group" className="mt-auto bg-band text-on-band/70 print:hidden">
      <div className="wrap flex flex-col items-center gap-5 py-10 text-center text-[13px] leading-relaxed sm:flex-row sm:items-end sm:justify-between sm:text-left">
        <div className="grid gap-2">
          <WorldLogo world="group" className="mx-auto h-8 text-on-band sm:mx-0" label="Zulhaco Group" />
          <p>
            {c.legal} · {c.rc} · {c.address.replace(/, Nigeria$/, "")}
          </p>
          {contact.hours?.length > 0 && <p>{contact.hours.join(" · ")}</p>}
          <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-3 gap-y-1 sm:justify-start">
            {links.map(([h, l]) => (
              <Link key={h} href={h} className="text-on-band/70 underline-offset-2 hover:text-on-band hover:underline">
                {l}
              </Link>
            ))}
          </nav>
          <p className="text-on-band/50">
            © {new Date().getFullYear()} {c.legal}
          </p>
        </div>
        <ul className="flex gap-2">
          {icons.map(([icon, label, href]) => (
            <li key={icon}>
              <a
                href={href}
                aria-label={label}
                title={label}
                {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="grid h-9 w-9 place-items-center rounded-full bg-on-band/10 text-on-band transition-colors hover:bg-on-band/20"
              >
                <Icon name={icon} size={16} />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
