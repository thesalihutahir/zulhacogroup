"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar, Icon } from "@/components/ui/core";
import { Modal } from "@/components/ui/overlay";
import ThemeToggle from "@/components/theme/ThemeToggle";
import WorldLogo from "./WorldLogo";
import { DIVISION_ICON } from "@/components/site/web";
import { DIVISION_SHORT } from "@/lib/world";
import { LEGAL_LINKS, isActive } from "@/lib/app-nav";
import { useMe } from "./useMe";
import { askUrl, divisionUrl, mainUrl } from "@/lib/core/division-address.js";
import site from "@/lib/site.json";

/* The public website's own chrome (approved 23 Dec 2026): a normal website header with links, a phone menu and a
   footer. The signed-in account and the admin have their own frame. */

/** The sign-in page that comes back to this address when it can. */
const SIGN_IN = "/account/login",
  SIGN_UP = "/account/login?mode=signup";

/** Header links. Sections with nothing published (`hide`) are left out. */
export const SITE_LINKS = [
  ["/", "Home"],
  ["/services", "Services"],
  ["/about", "About"],
  ["/portfolio", "Our work"],
  ["/contact", "Contact"],
];
/** On a division's own address the menu is about the division, with a way back to the group. */
const divisionLinks = (d, hide) => [
  ["/", "Home", divisionUrl(d)],
  ["/#services", "Services", divisionUrl(d, "/#services")],
  ...(hide.includes("/portfolio") ? [] : [["/portfolio", "Our work", divisionUrl(d, "/portfolio")]]),
  ["/contact", "Contact", divisionUrl(d, "/contact")],
  ["/group", "Zulhaco Group", mainUrl("/")],
];
const COMPANY_LINKS = [
  ["/about", "About"],
  ["/portfolio", "Our work"],
  ["/insights", "Insights"],
  ["/faq", "Questions"],
  ["/contact", "Contact"],
];
const shown = (hide) => (l) => !hide.some((x) => l[0].startsWith(x));
const current = (path, href) =>
  href === "/#services"
    ? path.startsWith("/services/")
    : href === "/services"
      ? path === "/services" || path.startsWith("/divisions")
      : isActive(path, href);

export function SiteHeader({ path, div, home = false, hide = [], quote: quotes = {}, whatsapp }) {
  const [menu, setMenu] = useState(false),
    me = useMe(path);
  useEffect(() => setMenu(false), [path]);
  const links = home ? divisionLinks(div, hide) : SITE_LINKS.filter(shown(hide)).map(([h, l]) => [h, l, h]);
  const main = home ? mainUrl : (p) => p;
  const ask = quotes[div || "group"] || { open: true, href: "/request-quote" },
    quote = div === "aid" ? main("/donate") : div ? askUrl(div, ask) : ask.href,
    quoteLabel = div === "aid" ? "Donate" : ask.open ? "Request a quote" : "Contact us";
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line/70 bg-page/90 backdrop-blur-md safe-t print:hidden">
        <div className="wrap flex h-[68px] items-center gap-3 sm:h-[76px] sm:gap-4">
          <Link
            href={div ? divisionUrl(div) : "/"}
            aria-label={div ? `Zulhaco ${DIVISION_SHORT[div]} home` : "Zulhaco Group home"}
            className="flex min-h-[44px] shrink-0 items-center gap-2.5 text-fg no-underline"
          >
            {/* Below 340px the full logo would be too small to read beside the buttons, so the symbol stands alone. */}
            <WorldLogo shape="symbol" className="h-8 -translate-y-[3px] min-[340px]:hidden" label="" />
            <WorldLogo
              world={div || "group"}
              className="hidden h-9 -translate-y-[3px] min-[340px]:block min-[380px]:h-10 sm:h-12"
              label=""
            />
          </Link>
          <nav aria-label="Main" className="mx-auto hidden lg:block">
            <ul className="flex items-center gap-1">
              {links.map(([h, l, to]) => (
                <li key={h}>
                  <Link
                    href={to}
                    aria-current={current(path, h) ? "page" : undefined}
                    className={`rounded-full px-3.5 py-2 text-[15px] font-medium no-underline transition-colors hover:text-fg ${current(path, h) ? "text-fg" : "text-muted"}`}
                  >
                    {l}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <AccountButton me={me} main={main} />
            <Link
              href={quote}
              className="hidden min-h-[44px] items-center whitespace-nowrap rounded-full bg-primary px-5 text-[15px] font-semibold text-on-primary no-underline transition-colors hover:bg-primary-hover sm:inline-flex"
            >
              {quoteLabel}
            </Link>
            <button
              type="button"
              onClick={() => setMenu(true)}
              aria-expanded={menu}
              aria-label="Menu"
              className="grid h-11 w-11 place-items-center rounded-full text-fg transition-colors hover:bg-tint lg:hidden"
            >
              <Icon name="menu" size={24} />
            </button>
          </div>
        </div>
      </header>
      <Modal open={menu} onClose={() => setMenu(false)} title="Menu" size="sm">
        <nav aria-label="Menu" className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <AccountCard me={me} main={main} close={() => setMenu(false)} />
          <ul className="grid">
            {links.map(([h, l, to]) => (
              <li key={h}>
                <Link
                  href={to}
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
                    href={divisionUrl(d.slug)}
                    onClick={() => setMenu(false)}
                    data-world={d.slug}
                    className="flex min-h-[52px] items-center gap-2 rounded-row bg-band px-3 text-on-band no-underline"
                  >
                    <Icon name={DIVISION_ICON[d.slug]} size={20} />
                    <span className="font-semibold">{DIVISION_SHORT[d.slug]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Appearance</span>
            <ThemeToggle compact />
          </div>
        </nav>
      </Modal>
      <AskBar path={path} href={quote} label={quoteLabel} whatsapp={div === "aid" ? null : whatsapp} />
    </>
  );
}

const pill =
  "inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-line text-[15px] font-semibold text-fg no-underline transition-colors hover:border-fg/40";

/** Always in view, on every page and screen: "Sign in", or the customer's own picture and name once they have. */
function AccountButton({ me, main }) {
  if (!me)
    return (
      <Link href={main(SIGN_IN)} className={`${pill} whitespace-nowrap px-4`}>
        <Icon name="user" size={18} />
        Sign in
      </Link>
    );
  const name = me.first || "My account";
  return (
    <Link href={main("/account")} aria-label="My account, you are signed in" className={`${pill} pl-1.5 pr-4`}>
      <span className="relative">
        <Avatar name={me.first || me.email || "Me"} src={me.photo} size={30} />
        <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-success-solid ring-2 ring-page" />
      </span>
      <span className="max-w-[92px] truncate sm:max-w-[140px]">{name}</span>
    </Link>
  );
}

/** The top of the phone menu: whether the visitor is signed in, and what they can do about it. */
function AccountCard({ me, main, close }) {
  const solid =
      "flex min-h-[48px] items-center justify-center rounded-full bg-primary px-3 text-[15px] font-semibold text-on-primary no-underline",
    line =
      "flex min-h-[48px] items-center justify-center rounded-full whitespace-nowrap border-2 border-line px-1.5 text-[15px] font-semibold text-fg no-underline";
  if (!me)
    return (
      <div className="min-w-0 rounded-[20px] bg-panel p-4">
        <p className="font-semibold">You are not signed in</p>
        <p className="mt-0.5 text-sm text-muted">Sign in to see your prices, pay and follow your jobs.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link href={main(SIGN_IN)} onClick={close} className={solid}>
            Sign in
          </Link>
          <Link href={main(SIGN_UP)} onClick={close} className={line}>
            Create account
          </Link>
        </div>
      </div>
    );
  return (
    <div className="min-w-0 rounded-[20px] bg-panel p-4">
      <div className="flex items-center gap-3">
        <Avatar name={me.first || me.email || "Me"} src={me.photo} size={44} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{me.first ? `Hello, ${me.first}` : "You are signed in"}</p>
          {me.email && <p className="truncate text-sm text-muted">Signed in as {me.email}</p>}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link href={main("/account")} onClick={close} className={solid}>
          My account
        </Link>
        <Link href={main("/account/jobs")} onClick={close} className={line}>
          My jobs
        </Link>
      </div>
    </div>
  );
}

// Pages that already are the answer to "what do I do next", or that are about something else.
const NO_BAR = /^\/(account|contact|donate|unsubscribe|v|offline)(\/|$)/;

/** Phones: the request button stays at the bottom of the screen once the page's own first button has scrolled away. */
function AskBar({ path, href, label, whatsapp }) {
  const [on, setOn] = useState(false);
  const off = NO_BAR.test(path);
  useEffect(() => {
    if (off) return;
    // Away again where the page ends with its own request button and the footer.
    const end = document.getElementById("start") || document.querySelector("footer");
    const look = () =>
      setOn(window.scrollY > 420 && !(end && end.getBoundingClientRect().top < window.innerHeight - 60));
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, [off, path]);
  if (off) return null;
  return (
    <div
      inert={!on}
      className={`fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-page/95 backdrop-blur-md transition-transform duration-300 ease-out motion-reduce:transition-none sm:hidden print:hidden ${on ? "" : "translate-y-full"}`}
    >
      <div className="safe-b">
        <div className="wrap flex items-center gap-2 py-2.5">
          <Link
            href={href}
            className="press flex min-h-[50px] flex-1 items-center justify-center rounded-full bg-primary font-semibold text-on-primary no-underline"
          >
            {label}
          </Link>
          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat with us on WhatsApp"
              className="grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full border-2 border-line text-fg"
            >
              <Icon name="whatsapp" size={24} />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/** The footer. Its logo is the division's own on that division's pages. A phone gets the short one: the logo, one way to call and to write, and three pages. */
export function SiteFooter({ div, home = false, hide = [], hours = [], phones = [], email }) {
  const c = site.company;
  const main = home ? mainUrl : (p) => p;
  const company = COMPANY_LINKS.filter(shown(home ? [] : hide)).map(([h, l]) => [main(h), l]);
  const logo = (className) => (
    <span data-world={div || "group"} className="inline-flex text-on-band">
      <WorldLogo
        world={div || "group"}
        onBand
        className={className}
        label={div ? `Zulhaco ${DIVISION_SHORT[div]}` : "Zulhaco Group"}
      />
    </span>
  );
  const round =
    "grid h-11 w-11 place-items-center rounded-full border-2 border-on-band/25 text-on-band transition-colors hover:border-on-band/70";
  return (
    <footer data-world="group" className="mt-auto bg-band text-on-band/80 print:hidden">
      <div className="wrap pb-6 pt-8 sm:pb-8 sm:pt-16">
        <div className="sm:hidden">
          <div className="flex items-center justify-between gap-4">
            {logo("h-11")}
            <div className="flex gap-2">
              {phones[0] && (
                <a href={`tel:${phones[0]}`} aria-label={`Call ${phones[0]}`} className={round}>
                  <Icon name="phone" size={18} />
                </a>
              )}
              {email && (
                <a href={`mailto:${email}`} aria-label={`Email ${email}`} className={round}>
                  <Icon name="mail" size={18} />
                </a>
              )}
            </div>
          </div>
          <nav aria-label="Company" className="mt-4 flex flex-wrap gap-x-5">
            {["Services", "About", "Contact"].map((l) => (
              <Link
                key={l}
                href={main(`/${l.toLowerCase()}`)}
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-on-band no-underline"
              >
                {l}
              </Link>
            ))}
          </nav>
        </div>
        <div className="hidden grid-cols-2 gap-8 sm:grid lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div className="col-span-2 lg:col-span-1">
            {logo("h-14")}
            <p className="mt-5 max-w-xs text-[15px] leading-relaxed">
              {c.legal} · {c.rc}
              <br />
              {c.address.replace(/, Nigeria$/, "")}
            </p>
          </div>
          <FooterList
            title="Services"
            links={site.divisions.map((d) => [divisionUrl(d.slug), DIVISION_SHORT[d.slug]])}
          />
          <FooterList title="Company" links={company} />
          <div className="col-span-2 lg:col-span-1">
            <h2 className="mb-3 !text-sm !font-semibold !tracking-normal text-on-band">Talk to us</h2>
            <ul className="grid gap-2 text-[15px]">
              {phones.map((p) => (
                <li key={p}>
                  <a href={`tel:${p}`} className="text-on-band/80 no-underline hover:text-on-band">
                    {p}
                  </a>
                </li>
              ))}
              {email && (
                <li>
                  <a href={`mailto:${email}`} className="break-words text-on-band/80 no-underline hover:text-on-band">
                    {email}
                  </a>
                </li>
              )}
              {hours.map((h) => (
                <li key={h} className="text-on-band/60">
                  {h}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 border-t border-on-band/15 pt-3 text-[13px] text-on-band/60 sm:mt-10 sm:gap-3 sm:pt-5 sm:text-sm">
          <span>
            © {new Date().getFullYear()} {c.legal}
            <span className="sm:hidden"> · {c.rc}</span>
          </span>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-4">
            {LEGAL_LINKS.map(([h, l]) => (
              <Link
                key={h}
                href={main(h)}
                className="inline-flex items-center text-on-band/60 no-underline hover:text-on-band max-sm:min-h-[40px]"
              >
                {l}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}

function FooterList({ title, links }) {
  return (
    <div>
      <h2 className="mb-3 !text-sm !font-semibold !tracking-normal text-on-band">{title}</h2>
      <ul className="grid gap-2 text-[15px]">
        {links.map(([h, l, to]) => (
          <li key={h}>
            <Link href={h} className="text-on-band/80 no-underline hover:text-on-band">
              {l}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
