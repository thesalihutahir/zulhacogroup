import Link from "next/link";
import { Icon } from "@/components/ui/core";
import { DIVISION_SHORT } from "@/lib/world";
import { workUrl } from "@/lib/core/work.js";

/* Finished work on the public pages (31 Dec 2026). What staff write in Settings > Website > Our work is what shows here;
   the admin's preview uses the same card. */

/** A piece of work: its cover, name and kind. Opens its own page. big: the large first one. still: a preview, not a link. */
export function WorkCard({ w, big = false, showDivision = false, still = false }) {
  const about = [showDivision && (DIVISION_SHORT[w.division] || "Zulhaco Group"), w.kind].filter(Boolean).join(" · ");
  const inner = (
    <>
      <span
        className={`relative block overflow-hidden rounded-[20px] bg-panel ${big ? "aspect-[4/3] lg:aspect-auto lg:min-h-0 lg:flex-1" : "aspect-square sm:aspect-[4/3]"}`}
      >
        {w.images[0] ? (
          <img
            src={w.images[0]}
            alt=""
            loading={big ? undefined : "lazy"}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-muted">
            <Icon name="image" size={36} />
          </span>
        )}
        {w.images.length > 1 && (
          <span className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-full bg-band/90 px-2.5 py-1 text-[13px] font-semibold tabular-nums text-on-band">
            <Icon name="image" size={14} />
            {w.images.length}
            <span className="sr-only"> pictures</span>
          </span>
        )}
      </span>
      <span className="block pt-3 sm:pt-4">
        <span
          className={`block font-semibold tracking-[-0.02em] group-hover:underline ${big ? "text-[20px] leading-snug sm:text-[24px]" : "text-[16px] leading-snug sm:text-[18px]"}`}
        >
          {w.title}
        </span>
        {about && <span className="mt-0.5 block text-sm text-muted sm:text-[15px]">{about}</span>}
      </span>
    </>
  );
  const cls = "group flex h-full flex-col text-fg no-underline";
  return still ? (
    <div className={cls}>{inner}</div>
  ) : (
    <Link href={workUrl(w)} className={cls}>
      {inner}
    </Link>
  );
}

/** Work in rows. lead: the first one is large. */
export function WorkCards({ items, lead = false, showDivision = false, className = "" }) {
  const large = lead && items.length > 2;
  return (
    <ul
      className={`grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-12 ${lead ? "lg:grid-cols-3" : "lg:grid-cols-4"} ${className}`}
    >
      {items.map((w, i) => (
        <li key={w.id} className={large && !i ? "col-span-2 lg:row-span-2" : ""}>
          <WorkCard w={w} big={large && !i} showDivision={showDivision} />
        </li>
      ))}
    </ul>
  );
}
