import Link from "next/link";
import WorldImage from "@/components/ui/WorldImage";
import { Icon } from "@/components/ui/core";
import { JOB_STEPS } from "@/lib/core/job-flow.js";

/* Sections shared by the home pages (30 Dec 2026): open space, thin lines, real work gathered in one
   grid per page instead of scattered. */

const SIZED = /^\/images\/(.*)\.webp$/;
/** Our own pictures have smaller copies (scripts/image-sizes.mjs); uploaded ones are used as they are. */
function Picture({ p, sizes }) {
  const own = SIZED.exec(p.src)?.[1];
  return (
    <img
      src={p.src}
      srcSet={own ? `/images/_sized/${own}-640.webp 640w, /images/_sized/${own}-1200.webp 1200w` : undefined}
      sizes={sizes}
      alt={p.alt}
      loading="lazy"
      decoding="async"
      style={p.at && !p.own ? { objectPosition: p.at } : undefined}
      className="h-full w-full object-cover"
    />
  );
}

// Where each picture sits on a 2-column and a 4-column grid. Every layout fills its rectangle. A phone shows the first
// five: one large, four small.
const PLACES = {
  5: ["col-span-2 row-span-2", "", "", "", ""],
  6: ["col-span-2 row-span-2", "", "row-span-2", "", "col-span-2", "col-span-2"],
  8: [
    "col-span-2 row-span-2",
    "sm:row-span-2",
    "",
    "",
    "",
    "sm:row-span-2 lg:row-span-1",
    "",
    "col-span-2 lg:col-span-1",
  ],
};

/** A picture of published work opens that work's page. */
const WorkLink = ({ href, children }) =>
  href ? (
    <Link href={href} className="press block h-full w-full">
      {children}
    </Link>
  ) : (
    children
  );

/** Finished work in one bento grid. */
export function WorkGrid({ pictures }) {
  const places = PLACES[pictures.length] || [];
  return (
    <ul className="mt-8 grid auto-rows-[42vw] grid-cols-2 gap-3 sm:auto-rows-[200px] sm:gap-4 lg:auto-rows-[248px] lg:grid-cols-4">
      {pictures.map((p, i) => (
        <li
          key={p.id}
          className={`overflow-hidden rounded-[20px] bg-panel ${places[i] || ""} ${i > 4 ? "max-sm:hidden" : ""}`}
        >
          <WorkLink href={p.href}>
            <Picture
              p={p}
              sizes={
                /col-span-2/.test(places[i] || "")
                  ? "(min-width: 1024px) 580px, 100vw"
                  : "(min-width: 1024px) 285px, 50vw"
              }
            />
          </WorkLink>
        </li>
      ))}
    </ul>
  );
}

/** What a division offers: one picture for each kind of work. Each opens its own page with the products. */
export function OfferCards({ items }) {
  const five = items.length === 5;
  return (
    <ul className="mt-7 grid gap-3 sm:mt-10 sm:gap-4 sm:grid-cols-2 lg:grid-cols-6">
      {items.map((g, i) => (
        <li
          key={g.href}
          className={`${five && i > 1 ? "lg:col-span-2" : "lg:col-span-3"} ${five && i === 4 ? "sm:max-lg:col-span-2" : ""}`}
        >
          <Link
            href={g.href}
            className="press group relative flex h-[88px] items-center overflow-hidden rounded-[20px] bg-band text-on-band no-underline sm:h-[320px] sm:items-end sm:rounded-[24px]"
          >
            {g.src ? (
              <img src={g.src} alt="" loading="lazy" className={`${COVER} object-cover`} />
            ) : (
              <WorldImage
                name={g.image}
                ratio="h-full"
                className={COVER}
                sizes="(min-width: 1024px) 580px, (min-width: 640px) 50vw, 100vw"
              />
            )}
            {/* A phone's slim card is dark behind the name and shows its picture towards the arrow. */}
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-band from-35% via-band/80 via-65% to-band/40 sm:bg-gradient-to-t sm:from-band sm:from-0% sm:via-band/40 sm:via-50% sm:to-band/0"
            />
            <span className="relative flex w-full items-center justify-between gap-4 px-5 sm:items-end sm:p-7">
              <h3 className="max-w-[15em] !text-[18px] !font-semibold !leading-snug !tracking-[-0.02em] sm:!text-[20px]">
                {g.name}
              </h3>
              <Icon
                name="right"
                size={18}
                className="shrink-0 transition-transform duration-300 ease-out group-hover:translate-x-1 sm:mb-1"
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
const COVER =
  "absolute inset-0 h-full w-full transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none";

/** What a customer sees while a job is under way. An example, and it says so. */
export function JobExample({ at = 4 }) {
  return (
    <figure className="mx-auto w-full max-w-[400px]">
      <div data-world="prints" className="rounded-card bg-card p-6 text-fg shadow-md sm:p-7">
        <p className="text-sm text-muted">Your job</p>
        <p className="mt-0.5 text-[19px] font-bold tracking-[-0.02em]">200 paper bags</p>
        <ol className="mt-6">
          {JOB_STEPS.map((s, i) => {
            const done = i < at,
              now = i === at,
              last = i === JOB_STEPS.length - 1;
            return (
              <li key={s.id} className="relative flex gap-4 pb-5 last:pb-0">
                {!last && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-[11px] top-6 h-[calc(100%-24px)] w-0.5 ${done ? "bg-primary" : "bg-line"}`}
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${done ? "bg-primary text-on-primary" : now ? "border-[6px] border-primary bg-card" : "border-2 border-line bg-card"}`}
                >
                  {done && (
                    <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M2.5 6.3 5 8.7l4.5-5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span
                  className={`text-[15px] leading-6 ${now ? "font-semibold" : done ? "font-medium" : "text-muted"}`}
                >
                  {s.label}
                  <span className="sr-only">{done ? " (done)" : now ? " (now)" : ""}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <figcaption className="mt-3 text-center text-sm opacity-70">
        An example of what you see in your account
      </figcaption>
    </figure>
  );
}
