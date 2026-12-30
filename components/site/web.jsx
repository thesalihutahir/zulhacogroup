import Link from "next/link";
import { Icon } from "@/components/ui/core";

/* Building blocks of the public website (approved 23 Dec 2026): open, full-width sections on the page colour, big
   bold headings, thin dividers instead of cards. The signed-in account and the admin keep the card-based app look. */

const cx = (...a) => a.filter(Boolean).join(" ");

/** A full-width band. tone: page (default) | alt (the panel colour) | dark (the world's deep colour). */
export function Band({ tone = "page", id, className = "", inner = "", children, world, ...rest }) {
  const bg = tone === "alt" ? "bg-panel" : tone === "dark" ? "bg-band text-on-band" : "bg-page";
  return (
    <section id={id} data-world={world} className={cx(bg, "py-16 sm:py-20 lg:py-24", className)} {...rest}>
      <div className={cx("wrap band-in", inner)}>{children}</div>
    </section>
  );
}

/** Section heading with an optional lead line; `as="h1"` for the page title. */
export function Heading({ title, lead, as: H = "h2", className = "", children }) {
  return (
    <div className={cx("max-w-2xl", className)}>
      <H
        className={
          H === "h1"
            ? "!text-[clamp(2.25rem,6vw,3.75rem)] !font-bold !leading-[1.03] !tracking-[-0.04em]"
            : "!text-[clamp(1.875rem,4vw,2.5rem)] !font-bold !leading-[1.1] !tracking-[-0.035em]"
        }
      >
        {title}
      </H>
      {lead && <p className="mt-3 text-[17px] leading-relaxed text-muted">{lead}</p>}
      {children}
    </div>
  );
}

/** Text link with an arrow ("Learn more →"). */
export function MoreLink({ href, children, className = "" }) {
  return (
    <Link
      href={href}
      className={cx(
        "group/more inline-flex items-center gap-1.5 font-semibold text-primary no-underline hover:underline",
        className
      )}
    >
      {children}
      <Icon
        name="right"
        size={14}
        className="transition-transform duration-200 ease-out group-hover/more:translate-x-1"
      />
    </Link>
  );
}

/** What each division does, as an icon. The logo is the same for all four, so it can't tell them apart in a list. */
export const DIVISION_ICON = { prints: "printer", multimedia: "film", apparel: "shirt", aid: "handheart" };

/** A division's mark in a list: its icon on its deep colour, as a rounded square. */
export function DivisionMark({ world, size = 48 }) {
  return (
    <span
      data-world={world}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}
      className="grid shrink-0 place-items-center bg-band text-on-band"
      aria-hidden="true"
    >
      <Icon name={DIVISION_ICON[world]} size={Math.round(size * 0.5)} />
    </span>
  );
}
