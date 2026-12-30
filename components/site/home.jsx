import Link from "next/link";
import { JOB_STEPS } from "@/lib/core/job-flow.js";

/* Sections shared by the Group and Prints home pages (30 Dec 2026): open space, thin lines, real work gathered in one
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

// Where each picture sits on a 2-column phone grid and a 4-column desktop grid. Every layout fills its rectangle.
const PLACES = {
  6: ["col-span-2 row-span-2", "", "row-span-2", "", "col-span-2", "col-span-2"],
  8: ["col-span-2 row-span-2", "row-span-2", "", "", "", "row-span-2 lg:row-span-1", "", "col-span-2 lg:col-span-1"],
};

/** Finished work in one bento grid. */
export function WorkGrid({ pictures }) {
  const places = PLACES[pictures.length] || [];
  return (
    <ul className="mt-8 grid auto-rows-[42vw] grid-cols-2 gap-3 sm:auto-rows-[200px] sm:gap-4 lg:auto-rows-[248px] lg:grid-cols-4">
      {pictures.map((p, i) => (
        <li key={p.id} className={`overflow-hidden rounded-[20px] bg-panel ${places[i] || ""}`}>
          <Picture
            p={p}
            sizes={
              /col-span-2/.test(places[i] || "")
                ? "(min-width: 1024px) 580px, 100vw"
                : "(min-width: 1024px) 285px, 50vw"
            }
          />
        </li>
      ))}
    </ul>
  );
}

/** What we offer: one line per group of products, no boxes or icons. `href`: where a line leads. */
export function OfferList({ items, href }) {
  return (
    <ul className="border-b border-line">
      {items.map((g) => {
        const inner = (
          <>
            <h3 className="!text-[19px] !font-semibold !leading-snug !tracking-[-0.015em]">{g.name}</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted sm:mt-0">{g.items.join("\u00a0· ")}</p>
          </>
        );
        const cls = "grid gap-x-10 py-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]";
        return (
          <li key={g.name} className="border-t border-line">
            {href ? (
              <Link href={href} className={`${cls} text-fg no-underline`}>
                {inner}
              </Link>
            ) : (
              <div className={cls}>{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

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
