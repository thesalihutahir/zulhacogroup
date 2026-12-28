import Link from "next/link";
import { Icon } from "@/components/ui/core";
import { Money } from "@/components/ui/rows";

/** The dark card at the top of a money page: what the figure is, the figure, one line, then its buttons. */
export function Hero({ label, value, children, action }) {
  return (
    <section className="mb-3 rounded-[28px] bg-band p-5 text-on-band lg:p-[26px]">
      <p className="text-[13px] text-on-band/75">{label}</p>
      {value !== undefined && <Money value={value} className="mt-1.5 block text-[40px] lg:text-[42px]" />}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[13px] text-on-band/75">{children}</div>
      {action && (
        <Link
          href={action.href}
          className="mt-[18px] flex h-[46px] items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-deep no-underline transition-transform active:scale-[0.97] dark:bg-primary dark:text-on-primary"
        >
          {action.icon && <Icon name={action.icon} size={18} />}
          {action.label}
        </Link>
      )}
    </section>
  );
}
