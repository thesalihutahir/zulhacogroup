import Link from "next/link";
import site from "@/lib/site.json";

const links = [{ href: "/", label: "Home" }, { href: "/#divisions", label: "Divisions" }, { href: "/#about", label: "About" }, { href: "/#contact", label: "Contact" }];

export function Header() {
  return (
    <header className="site-header">
      <div className="wrap">
        <Link href="/" className="brand" aria-label="Zulhaco Group home"><img src="/brand/logo-group.svg" alt="Zulhaco Group" /></Link>
        <nav className="nav" aria-label="Main">
          {links.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
          <Link href="/#contact" className="btn btn-cta">Request a Quote</Link>
        </nav>
        <details className="menu">
          <summary aria-label="Menu">Menu</summary>
          <nav aria-label="Mobile">
            {links.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
            <Link href="/#contact" className="btn btn-cta">Request a Quote</Link>
          </nav>
        </details>
      </div>
    </header>
  );
}

export function Footer() {
  const c = site.company;
  return (
    <footer className="site-footer" id="contact">
      <div className="wrap grid c2">
        <div>
          <img src="/brand/logo-group-light.svg" alt="Zulhaco Group" />
          <p>{c.tagline}</p>
          <p className="muted">{c.legal} · {c.rc} · Incorporated {c.incorporated} · SMEDAN-registered</p>
        </div>
        <div>
          <p className="label" style={{ color: "#A9C9D2" }}>Contact</p>
          <p>{c.address}</p>
          <p>{c.phones.join(" · ")}<br />{c.email}</p>
          <p>{c.hours.map((h) => <span key={h}>{h}<br /></span>)}</p>
        </div>
      </div>
      <div className="wrap"><small>© {new Date().getFullYear()} {c.legal}. All rights reserved.</small></div>
    </footer>
  );
}
