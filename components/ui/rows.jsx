import Link from "@/components/ui/Link";
import { Icon, Badge } from "./core";
import { IconCircle } from "./app";
import { naira } from "@/lib/format";

/* The work-screen list (approved 27 Dec 2026): one white card, a line between rows. */

const TONE = {
  warning: "!bg-warning-bg !text-warning-fg",
  danger: "!bg-danger-bg !text-danger-fg",
  success: "!bg-success-bg !text-success-fg",
};
const line = "flex min-h-[66px] w-full items-center gap-3 px-3 py-3 text-left text-fg no-underline";
const low = "flex min-h-[48px] w-full items-center gap-3 px-3 py-2 text-left text-fg";
const press = "rounded-row press hover:bg-tint/60 active:bg-tint";

/** White card of rows. Children: Item. */
export const Items = ({ children, label, className = "" }) => (
  <ul
    aria-label={label}
    className={`rows-in divide-y divide-line/60 overflow-hidden rounded-card bg-card px-1.5 py-1.5 shadow-sm ${className}`}
  >
    {children}
  </ul>
);

/** One row (href: a page, file: a download, onClick: a button, none: plain; `compact`: a lower plain row, for a list of switches): icon, title, one line under it, and a figure or a status on the right. */
export function Item({
  href,
  icon,
  tone,
  title,
  sub,
  value,
  status,
  statusTone,
  children,
  file,
  onClick,
  compact,
  pressed,
}) {
  const body = (
    <>
      {icon && <IconCircle icon={icon} size={42} className={TONE[tone] || ""} />}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block text-[15px] font-semibold leading-snug tracking-[-0.01em]">{title}</span>
        {sub && <span className="line-clamp-2 block text-[13px] leading-snug text-muted">{sub}</span>}
      </span>
      {(value != null || status) && (
        <span className="shrink-0 text-right">
          {value != null && <span className="block text-[15px] font-semibold tabular-nums">{value}</span>}
          {status && (
            <Badge tone={statusTone} dot className={value != null ? "mt-0.5" : ""}>
              {status}
            </Badge>
          )}
        </span>
      )}
      {children}
      {(href || onClick) && pressed === undefined && value == null && !status && (
        <Icon name="right" size={16} className="shrink-0 text-muted" />
      )}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className={`${line} ${press}`}>
          {body}
        </Link>
      ) : file ? (
        <a href={file} className={`${line} ${press}`}>
          {body}
          <Icon name="download" size={18} className="text-muted" />
        </a>
      ) : onClick ? (
        <button type="button" onClick={onClick} aria-pressed={pressed} className={`${line} ${press}`}>
          {body}
        </button>
      ) : (
        <div className={compact ? low : line}>{body}</div>
      )}
    </li>
  );
}

/** One job as a row (Home, Jobs, a customer's page). r: a row from lib/core/jobs-list.js. `who`: show the customer. `owed`: the
 *  figure is what is left to pay instead of the total. */
export function JobItem({ r, who = true, owed = false, href }) {
  const open = r.step !== "done" && r.step !== "stopped";
  const due = r.dueLabel && open ? (r.late ? `late, ${r.dueLabel}` : `due ${r.dueLabel}`) : "";
  const what = r.what || r.ref;
  return (
    <Item
      href={href || `/admin/jobs/${r.id}`}
      icon={r.icon}
      title={who ? r.name : what}
      sub={
        <>
          {who ? what : r.ref}
          {due && (
            <>
              {", "}
              <span className={r.late ? "font-medium text-danger-fg" : ""}>{due}</span>
            </>
          )}
        </>
      }
      value={owed ? naira(r.owed) : r.total === null ? "No price yet" : naira(r.total)}
      status={r.stepLabel}
      statusTone={r.tone}
    />
  );
}

/** "Needs you" and other headings between lists, with an optional link on the right. */
export const Head = ({ title, action, className = "" }) => (
  <div className={`mb-3 mt-6 flex items-baseline justify-between gap-3 px-1 ${className}`}>
    <h2 className="!text-[19px] !font-bold !tracking-[-0.025em]">{title}</h2>
    {action && (
      <Link href={action.href} className="py-1 text-[13px] font-medium text-muted no-underline hover:text-fg">
        {action.label}
      </Link>
    )}
  </div>
);

/** ₦2,275,850.00 with the kobo quieter. */
export function Money({ value, className = "text-[40px]" }) {
  const n = Number(value) || 0,
    [a, b] = Math.abs(n).toFixed(2).split(".");
  return (
    <span className={`font-bold leading-[1.1] tracking-[-0.04em] tabular-nums ${className}`}>
      {n < 0 ? "−" : ""}₦{Number(a).toLocaleString("en-NG")}
      <span className="text-[0.55em] font-semibold opacity-50">.{b}</span>
    </span>
  );
}
