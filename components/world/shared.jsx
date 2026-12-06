import Link from "next/link";
import { Button, Icon } from "@/components/ui/core";
import WorldImage from "@/components/ui/WorldImage";
import PortfolioGrid from "@/components/site/PortfolioGrid";
import { serviceImage } from "@/lib/images";

/** Sticky sub-navigation inside a division world. */
export function WorldBar({ d, links }) {
  return (
    <div className="sticky top-14 z-20 border-b border-line bg-page/90 backdrop-blur sm:top-0 lg:top-[76px]">
      <div className="wrap flex items-center gap-3 py-2">
        <Link href="/divisions" aria-label="All divisions" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted no-underline hover:bg-panel"><Icon name="left" size={18} /></Link>
        <span className="hidden shrink-0 text-sm sm:inline">{d.name}</span>
        <nav className="no-scrollbar flex flex-1 gap-1 overflow-x-auto" aria-label={`${d.name} sections`}>{links.map(([h, l]) => <a key={h} href={h} className="whitespace-nowrap rounded-full px-3 py-1.5 text-sm text-muted no-underline transition hover:bg-panel hover:text-fg">{l}</a>)}</nav>
        <Button href={`/request-quote?division=${d.slug}`} size="sm" className="shrink-0 !rounded-[var(--r-btn)]">{d.slug === "aid" ? "Get involved" : "Quote"}</Button>
      </div>
    </div>
  );
}
export const svcImg = (s, d, i) => (s.images?.[0] ? <img src={s.images[0]} alt={s.title} className="img-zoom h-full w-full object-cover" loading="lazy" /> : <WorldImage name={serviceImage(d.slug, i)} alt="" ratio="h-full" className="img-zoom" />);

export function WorldPortfolio({ d, work }) {
  return (
    <section id="work" className="section"><div className="wrap">
      <div className="reveal mb-8 max-w-2xl"><p className="kicker">Work</p><h2>Recent {d.name.replace("Zulhaco ", "").toLowerCase()} projects.</h2></div>
      <PortfolioGrid items={work} divisions={[{ slug: d.slug, name: d.name }]} hideTabs />
    </div></section>
  );
}
export function WorldCTA({ d, title, text, label }) {
  return (
    <section className="section"><div className="wrap"><div className="reveal r-card bg-band p-8 text-on-band sm:p-14">
      <h2 className="mb-3 max-w-xl">{title}</h2><p className="mb-8 max-w-xl text-on-band/75">{text}</p>
      <Button href={`/request-quote?division=${d.slug}`} icon="arrow" size="lg" className="!border-on-band !bg-on-band !text-band !rounded-[var(--r-btn)]">{label || "Request a Quote"}</Button>
    </div></div></section>
  );
}
export function Steps({ steps, className = "" }) {
  return (
    <ol className={`grid gap-6 ${className}`}>{steps.map((s, i) => (
      <li key={s} className={`reveal reveal-d${Math.min(i + 1, 4)} flex items-center gap-4`}><span className="grid h-11 w-11 shrink-0 place-items-center r-btn bg-primary text-on-primary">{i + 1}</span><span className="text-lg">{s}</span></li>))}</ol>
  );
}
