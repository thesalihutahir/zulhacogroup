import Link from "next/link";
import { Button, Icon } from "@/components/ui/core";
import WorldImage from "@/components/ui/WorldImage";
import PortfolioGrid from "@/components/site/PortfolioGrid";
import { serviceImage } from "@/lib/images";

/** Section links now live in the division header (desktop) and bottom bar (phone); kept as a no-op for callers. */
export const svcImg = (s, d, i) =>
  s.images?.[0] ? (
    <img src={s.images[0]} alt={s.title} className="img-zoom h-full w-full object-cover" loading="lazy" />
  ) : (
    <WorldImage
      name={serviceImage(d.slug, i)}
      alt=""
      ratio="h-full"
      className="img-zoom"
      sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
    />
  );

export function WorldPortfolio({ d, work }) {
  if (!work?.length) return null; // nothing published yet: leave the section out
  return (
    <section id="work" className="section">
      <div className="wrap">
        <div className="reveal mb-8 max-w-2xl">
          <h2>Recent work from {d.name}.</h2>
        </div>
        <PortfolioGrid items={work} divisions={[{ slug: d.slug, name: d.name }]} hideTabs />
      </div>
    </section>
  );
}
export function WorldCTA({ d, title, text, label }) {
  return (
    <section className="section">
      <div className="wrap">
        <div className="reveal r-card bg-band p-8 text-on-band sm:p-14">
          <h2 className="mb-3 max-w-xl">{title}</h2>
          <p className="mb-8 max-w-xl text-on-band/75">{text}</p>
          <Button
            href={`/request-quote?division=${d.slug}`}
            icon="arrow"
            size="lg"
            className="!border-on-band !bg-on-band !text-band !rounded-[var(--r-btn)]"
          >
            {label || "Request a Quote"}
          </Button>
        </div>
      </div>
    </section>
  );
}
export function Steps({ steps, className = "" }) {
  return (
    <ol className={`grid gap-6 ${className}`}>
      {steps.map((s, i) => (
        <li key={s} className={`reveal reveal-d${Math.min(i + 1, 4)} flex items-center gap-4`}>
          <span className="grid h-11 w-11 shrink-0 place-items-center r-btn bg-primary text-on-primary">{i + 1}</span>
          <span className="text-lg">{s}</span>
        </li>
      ))}
    </ol>
  );
}
