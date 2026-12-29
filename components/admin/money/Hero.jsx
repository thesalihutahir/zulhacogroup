import Link from "@/components/ui/Link";
import { Icon } from "@/components/ui/core";
import { Money } from "@/components/ui/rows";

const PILL =
  "flex h-[46px] flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold no-underline transition-transform active:scale-[0.97]";

/** The amber words on a dark money card when the money is low (lowMoney in lib/core/finance-overview.js). */
export const LowMoney = ({ text }) =>
  text ? (
    <span className="mt-2.5 flex w-fit items-center gap-1.5 rounded-full bg-warning-solid px-3 py-1 text-[13px] font-semibold text-warning-on">
      <Icon name="alert" size={16} />
      {text}
    </span>
  ) : null;

/** The one or two buttons at the foot of a dark card; the first is the main one. */
export function HeroActions({ actions, className = "" }) {
  if (!actions.length) return null;
  return (
    <div className={`mt-[18px] flex gap-2 ${className}`}>
      {actions.map((a, i) => (
        <Link
          key={a.href}
          href={a.href}
          className={`${PILL} ${i ? "bg-on-band/15 text-on-band" : "bg-white text-deep dark:bg-primary dark:text-on-primary"}`}
        >
          {a.icon && <Icon name={a.icon} size={18} />}
          {a.label}
        </Link>
      ))}
    </div>
  );
}

/** The dark card at the top of a money page: what the figure is, the figure, one line, then its buttons. */
export function Hero({ label, value, children, action }) {
  return (
    <section className="mb-3 rounded-[28px] bg-band p-5 text-on-band lg:p-[26px]">
      <p className="text-[13px] text-on-band/75">{label}</p>
      {value !== undefined && <Money value={value} className="mt-1.5 block text-[40px] lg:text-[42px]" />}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[13px] text-on-band/75">{children}</div>
      <HeroActions actions={[].concat(action || [])} />
    </section>
  );
}
