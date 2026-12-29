import { naira2 } from "@/lib/format";
import Link from "@/components/ui/Link";
import { Icon, Badge } from "./core";

/* App kit: the building blocks every screen is made of (public site, client account and admin).
   Rules live in DESIGN.md: cards on a canvas, one hero card per screen, rows on phones, figures instead of charts. */

const cx = (...a) => a.filter(Boolean).join(" ");

/** Screen header (23 Dec 2026 design): an optional round back button above a big bold title and its sub line;
 *  one optional action on the right of the title. */
export function PageHeader({ title, sub, back, backLabel = "Back", action, className = "" }) {
  return (
    <header className={cx("mb-6", className)}>
      {back && (
        <Link
          href={back}
          aria-label={backLabel}
          className="mb-4 grid h-11 w-11 place-items-center rounded-full bg-card text-fg no-underline shadow-sm transition-transform active:scale-95"
        >
          <Icon name="left" size={20} />
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-[16rem]">
          <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">{title}</h1>
          {sub && <p className="mt-1.5 max-w-2xl text-base text-muted">{sub}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </header>
  );
}

/** White rounded card on the canvas. Pass href to make the whole card a link. */
export function Card({ href, className = "", children, as: As = "div", ...rest }) {
  const cls = cx("block rounded-card bg-card p-5 text-fg shadow-sm", className);
  if (href)
    return (
      <Link href={href} className={cx(cls, "no-underline press hover:shadow-md")} {...rest}>
        {children}
      </Link>
    );
  return (
    <As className={cls} {...rest}>
      {children}
    </As>
  );
}

/** The one dark card per screen: holds the most important thing (next action, amount due, job that needs you). */
export function HeroCard({ className = "", children, ...rest }) {
  return (
    <section className={cx("rounded-hero bg-band p-6 text-on-band shadow-nav sm:p-7", className)} {...rest}>
      {children}
    </section>
  );
}

/** Titled group of content with an optional "See all" link. */
export function Section({ title, action, className = "", children, id }) {
  return (
    <section className={cx("mt-8", className)} aria-labelledby={id}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3 px-1">
          {title && (
            <h2 id={id} className="!text-[1.1875rem] !font-bold !tracking-[-0.025em]">
              {title}
            </h2>
          )}
          {action && (
            <Link
              href={action.href}
              className="rounded-full px-1 py-1.5 text-sm font-medium text-muted no-underline hover:text-fg"
            >
              {action.label}
            </Link>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

/** Icon tile used in rows, quick actions and tiles: a rounded square in the tint colour (23 Dec 2026 design). */
export function IconCircle({ icon, size = 44, className = "" }) {
  return (
    <span
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.33) }}
      className={cx("grid shrink-0 place-items-center bg-tint text-primary", className)}
      aria-hidden="true"
    >
      <Icon name={icon} size={Math.round(size * 0.45)} />
    </span>
  );
}

export const RowList = ({ children, className = "", label }) => (
  <ul className={cx("rows-in grid gap-2", className)} aria-label={label}>
    {children}
  </ul>
);

/** List row: icon circle, title, one sub-line, value or status on the right. */
export function Row({
  href,
  download,
  onClick,
  icon,
  lead,
  title,
  sub,
  value,
  valueSub,
  status,
  tone,
  trail,
  className = "",
}) {
  const body = (
    <>
      {lead || (icon && <IconCircle icon={icon} size={42} />)}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block font-semibold tracking-[-0.01em]">{title}</span>
        {sub && <span className="block truncate text-sm text-muted">{sub}</span>}
      </span>
      {(value != null || status || valueSub) && (
        <span className="shrink-0 text-right">
          {value != null && <span className="block font-semibold tabular-nums">{value}</span>}
          {status && (
            <span className={value != null ? "mt-0.5 block" : "block"}>
              <StatusPill tone={tone}>{status}</StatusPill>
            </span>
          )}
          {valueSub && <span className="block text-sm text-muted tabular-nums">{valueSub}</span>}
        </span>
      )}
      {trail}
      {(href || onClick) && !trail && <Icon name="right" size={16} className="shrink-0 text-muted" />}
    </>
  );
  const cls = cx(
    "flex min-h-[64px] w-full items-center gap-3 rounded-row bg-card px-4 py-3 text-left text-fg shadow-sm",
    className
  );
  return (
    <li className="min-w-0">
      {href && download ? (
        // A plain link: a client-side one would fetch the whole file before anyone asks for it.
        <a href={href} download className={cx(cls, "no-underline press hover:shadow-md")}>
          {body}
        </a>
      ) : href ? (
        <Link href={href} className={cx(cls, "no-underline press hover:shadow-md")}>
          {body}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={cx(cls, "press hover:shadow-md")}>
          {body}
        </button>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

/** Row of round action buttons (Send / Add / Request / More pattern). */
export function QuickActions({ items, className = "" }) {
  return (
    <nav aria-label="Quick actions" className={cx("rounded-card bg-card px-2 py-4 shadow-sm", className)}>
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((a) => {
          const inner = (
            <>
              <span className="grid h-14 w-14 place-items-center rounded-full bg-tint text-fg transition-transform group-active:scale-95">
                <Icon name={a.icon} size={24} />
              </span>
              <span className="text-center text-xs leading-tight text-muted">{a.label}</span>
            </>
          );
          const cls = "group flex flex-col items-center gap-2 px-1 text-fg no-underline";
          return (
            <li key={a.label}>
              {a.href ? (
                <a
                  href={a.href}
                  className={cls}
                  {...(a.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  {inner}
                </a>
              ) : (
                <button type="button" onClick={a.onClick} className={cx(cls, "w-full")}>
                  {inner}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** A big figure. Naira amounts show the kobo part muted (₦34,567.90). */
export function Figure({ value, format = "number", className = "", size = "lg" }) {
  const sz = size === "xl" ? "text-[2.25rem] sm:text-[2.5rem]" : size === "lg" ? "text-[1.75rem]" : "text-xl";
  const n = Number(value || 0);
  if (format === "naira") {
    const [whole, frac] = naira2(n).split(".");
    return (
      <span className={cx("font-semibold tracking-[-0.02em] tabular-nums", sz, className)}>
        {whole}
        <span className="opacity-50">.{frac}</span>
      </span>
    );
  }
  return (
    <span className={cx("font-semibold tracking-[-0.02em] tabular-nums", sz, className)}>
      {typeof value === "number" ? n.toLocaleString("en-NG") : (value ?? "–")}
    </span>
  );
}

/** Number tile: label, figure, one plain comparison line. No charts. */
export function StatTile({ label, value, format, note, href, icon, className = "" }) {
  const inner = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted">{label}</span>
        {icon && <IconCircle icon={icon} size={32} />}
      </span>
      <Figure value={value} format={format} className="mt-2 block" />
      {note && <span className="mt-1 block text-sm text-muted">{note}</span>}
    </>
  );
  const cls = cx("block rounded-card bg-card p-4 text-fg shadow-sm sm:p-5", className);
  return href ? (
    <Link href={href} className={cx(cls, "no-underline press hover:shadow-md")}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

/** Status shown as word + dot, never colour alone. tone: success | warning | danger | info | neutral */
export const StatusPill = ({ tone = "neutral", children, className = "" }) => (
  <Badge tone={tone} dot className={className}>
    {children}
  </Badge>
);

/** Dotted step tracker for a job's stages. current = index of the stage reached. */
export function StepTracker({ steps, current = 0, className = "", onBand = false }) {
  const done = onBand ? "bg-on-band" : "bg-primary";
  const todo = onBand ? "bg-on-band/30" : "bg-line";
  return (
    <ol className={cx("flex items-start", className)} aria-label="Progress">
      {steps.map((s, i) => (
        <li
          key={s}
          className="relative flex flex-1 flex-col items-center text-center"
          aria-current={i === current ? "step" : undefined}
        >
          {i > 0 && (
            <span aria-hidden="true" className={cx("absolute right-1/2 top-[7px] h-0.5 w-full", todo)}>
              {i <= current && <span className={cx("step-line absolute inset-0", done)} style={{ "--i": i }} />}
            </span>
          )}
          <span
            aria-hidden="true"
            style={{ "--i": i }}
            className={cx(
              "relative z-[1] h-4 w-4 rounded-full",
              i <= current && "step-dot",
              i < current
                ? done
                : i === current
                  ? cx(done, onBand ? "ring-4 ring-on-band/25" : "ring-4 ring-primary/20")
                  : todo
            )}
          />
          <span
            className={cx(
              "mt-1.5 px-0.5 text-[11px] leading-tight sm:text-xs",
              i <= current ? "font-medium" : onBand ? "text-on-band/70" : "text-muted"
            )}
          >
            {s}
            <span className="sr-only">{i < current ? " (done)" : i === current ? " (current)" : ""}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Segmented control made of links, so the choice lives in the URL. items: [{href,label,active}] */
export function Segmented({ items, label = "View", className = "" }) {
  return (
    <nav aria-label={label} className={cx("no-scrollbar -mx-1 overflow-x-auto px-1", className)}>
      <ul className="inline-flex gap-2">
        {items.map((it) => (
          <li key={it.href}>
            <Link
              href={it.href}
              aria-current={it.active ? "page" : undefined}
              scroll={false}
              className={cx(
                "flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-base font-medium no-underline transition-colors",
                it.active ? "chip-on" : "bg-card text-fg hover:bg-tint"
              )}
            >
              {it.label}
              {it.count > 0 && (
                <span
                  className={cx(
                    "grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums",
                    it.active ? "chip-count" : "bg-panel"
                  )}
                >
                  {it.count}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Filter chips (links, so filters live in the URL). */
export function FilterChips({ items, label = "Filter", className = "" }) {
  return (
    <nav aria-label={label} className={cx("no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0", className)}>
      <ul className="flex gap-2">
        {items.map((it) => (
          <li key={it.href}>
            <Link
              href={it.href}
              aria-current={it.active ? "page" : undefined}
              scroll={false}
              className={cx(
                "flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-base font-medium no-underline transition-colors",
                it.active ? "chip-on" : "bg-card text-fg hover:bg-tint"
              )}
            >
              {it.label}
              {it.count > 0 && <span className="tabular-nums opacity-75">{it.count}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Main action pinned to the bottom of the screen on phones (above the tab bar); inline from tablet up. */
export function StickyBar({ children, className = "" }) {
  return (
    <div
      className={cx(
        "sticky-bar print:hidden fixed inset-x-0 z-30 px-4 pb-3 pt-3 sm:static sm:mt-6 sm:p-0",
        "bg-gradient-to-t from-canvas via-canvas/95 to-canvas/0 sm:bg-none",
        className
      )}
    >
      <div className="mx-auto flex max-w-xl gap-2 sm:max-w-none">{children}</div>
    </div>
  );
}

/** Grid of icon tiles that lead somewhere (hub home screens, service grids). */
export function TileGrid({ items, className = "", cols = "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" }) {
  return (
    <ul className={cx("rows-in grid gap-3", cols, className)}>
      {items.map((t) => (
        <li key={t.href}>
          <Link
            href={t.href}
            className="flex h-full min-h-[112px] flex-col justify-between gap-3 rounded-card bg-card p-4 text-fg no-underline shadow-sm press hover:shadow-md"
          >
            <IconCircle icon={t.icon || "apps"} size={40} />
            <span>
              <span className="block font-medium leading-snug">{t.label}</span>
              {t.sub && <span className="mt-0.5 block text-sm text-muted">{t.sub}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
