import Link from "next/link";
import { Icon } from "@/components/ui/core";
import WorldImage from "@/components/ui/WorldImage";

export const HERO_IMAGE = { prints: "prints-design", multimedia: "mm-hero", apparel: "ap-hero", aid: "aid-hero" };

export const Container = ({ children, className = "" }) => <div className={`wrap ${className}`}>{children}</div>;
export const Block = ({ children, className = "", id, world }) => (
  <section id={id} data-world={world} className={`section ${className}`}>
    <div className="wrap">{children}</div>
  </section>
);
/** Section title and optional lead. (`kicker` is accepted for older callers but no longer shown.) Pass as="h1" when it is the page's main title. */
export const SectionHeading = ({ kicker, title, lead, className = "", as: H = "h2" }) => (
  <div className={`reveal mb-8 max-w-2xl sm:mb-12 ${className}`}>
    <H className={H === "h1" ? "h2-size" : undefined}>{title}</H>
    {lead && <p className="mt-4 text-lg text-muted">{lead}</p>}
  </div>
);
export const Pill = ({ children }) => (
  <span className="inline-flex items-center rounded-full border border-line px-3 py-1 text-sm text-muted">
    {children}
  </span>
);

/** A division doorway: image on top, then name, one line and an arrow. Uses its own world palette. */
export function DivisionCard({ d, index = 0, className = "" }) {
  return (
    <Link
      href={`/divisions/${d.slug}`}
      data-world={d.slug}
      className={`group reveal block overflow-hidden rounded-3xl bg-card text-fg no-underline shadow-md ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lg reveal-d${Math.min(index + 1, 4)} ${className}`}
    >
      <div className="relative overflow-hidden">
        <WorldImage
          name={HERO_IMAGE[d.slug]}
          alt=""
          ratio="aspect-[4/3]"
          className="img-zoom"
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
        />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/35 to-transparent" />
        <span className="absolute left-4 top-4 rounded-full bg-card/90 px-3 py-1 text-xs backdrop-blur">
          0{index + 1}
        </span>
      </div>
      <div className="p-5 sm:p-6">
        <div className="mb-2 h-1 w-10 rounded-full bg-primary" />
        <h3 className="mb-1.5 text-xl">{d.name}</h3>
        <p className="text-sm text-muted">{d.summary}</p>
        <span className="mt-4 inline-flex items-center gap-2 text-sm text-link">
          Enter <Icon name="arrow" size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  );
}
