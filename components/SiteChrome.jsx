import Link from "next/link";
import site from "@/lib/site.json";
import { getSettings } from "@/lib/settings";
import { LinkButton, waLink } from "@/components/ui";

const nav = [{ href: "/divisions", label: "Divisions" }, { href: "/portfolio", label: "Portfolio" }, { href: "/about", label: "About" }, { href: "/insights", label: "Insights" }, { href: "/contact", label: "Contact" }];

export function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-ink/10 bg-mist/95 backdrop-blur">
      <div className="wrap relative flex min-h-[64px] items-center justify-between gap-4">
        <Link href="/" aria-label="Zulhaco Group home"><img src="/brand/logo-group.svg" alt="Zulhaco Group" className="h-10 w-auto" /></Link>
        <nav className="hidden items-center gap-6 md:flex" aria-label="Main">
          {nav.map((n) => <Link key={n.href} href={n.href} className="no-underline hover:underline">{n.label}</Link>)}
          <Link href="/account" className="no-underline hover:underline">My account</Link>
          <LinkButton href="/request-quote" cta small>Request a Quote</LinkButton>
        </nav>
        <details className="md:hidden">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center px-2">Menu</summary>
          <nav className="absolute left-0 right-0 top-[64px] grid gap-1 border-b border-ink/10 bg-mist px-5 pb-6 pt-3" aria-label="Mobile">
            {nav.map((n) => <Link key={n.href} href={n.href} className="py-3 no-underline">{n.label}</Link>)}
            <Link href="/account" className="py-3 no-underline">My account</Link>
            <LinkButton href="/request-quote" cta>Request a Quote</LinkButton>
          </nav>
        </details>
      </div>
    </header>
  );
}

export async function Footer() {
  const s = await getSettings();
  const c = site.company;
  return (
    <footer className="bg-deep pb-8 pt-12 text-mist">
      <div className="wrap grid gap-10 md:grid-cols-3">
        <div>
          <img src="/brand/logo-group-light.svg" alt="Zulhaco Group" className="mb-4 h-14 w-auto" />
          <p>{c.tagline}</p>
          <p className="mt-3 text-sm text-[#A9C9D2]">{c.legal} · {c.rc}<br />Incorporated {c.incorporated} · SMEDAN-registered</p>
        </div>
        <div>
          <p className="kicker !text-[#A9C9D2]">Divisions</p>
          <ul className="grid gap-2">{site.divisions.map((d) => <li key={d.slug}><Link href={`/divisions/${d.slug}`} className="no-underline hover:underline">{d.name}</Link></li>)}</ul>
          <p className="kicker mt-6 !text-[#A9C9D2]">Legal</p>
          <ul className="grid gap-2 text-sm"><li><Link href="/privacy">Privacy</Link></li><li><Link href="/terms">Terms</Link></li><li><Link href="/cookies">Cookies</Link></li><li><Link href="/faq">FAQ</Link></li></ul>
        </div>
        <div>
          <p className="kicker !text-[#A9C9D2]">Contact</p>
          <p>{s.address}</p>
          <p className="mt-3">{(s.phones || []).join(" · ")}<br />{s.email}</p>
          <p className="mt-3 text-sm text-[#A9C9D2]">{(s.hoursText || []).map((h) => <span key={h}>{h}<br /></span>)}</p>
        </div>
      </div>
      <div className="wrap mt-10 text-sm text-[#A9C9D2]">© {new Date().getFullYear()} {c.legal}. All rights reserved.</div>
      <a href={waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.")} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp"
        className="fixed bottom-4 right-4 z-30 inline-flex min-h-[48px] items-center rounded-full bg-cta px-5 text-ink no-underline shadow-lg">WhatsApp us</a>
    </footer>
  );
}
