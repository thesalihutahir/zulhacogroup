import Link from "next/link";
import PageHead from "@/components/shell/PageHead";
import { Button, buttonClass, EmptyState } from "@/components/ui/core";
import { WorldMark } from "@/components/theme/WorldSync";

/** One screen of the customer's account: its colours and a comfortable width. */
export const Screen = ({ world, wide = false, children }) => (
  <div className={`mx-auto w-full ${wide ? "max-w-[860px]" : "max-w-[640px]"}`}>
    <WorldMark world={world} />
    {children}
  </div>
);

/** The dark card at the top of the account: one thing, one button. */
export const Hero = ({ hero }) => (
  <section className="rounded-[28px] bg-band p-[22px] text-on-band shadow-nav lg:p-7">
    {hero.job && <p className="truncate text-[13px] text-on-band/75">{hero.job}</p>}
    <p className="mt-1 text-[25px] font-bold leading-[1.15] tracking-[-0.035em] [text-wrap:balance]">{hero.title}</p>
    {hero.note && <p className="mt-1 text-[13px] text-on-band/75">{hero.note}</p>}
    <Link
      href={hero.href}
      className={buttonClass({
        block: true,
        className: "mt-[18px] !border-on-band !bg-on-band !text-band hover:!opacity-90",
      })}
    >
      {hero.button}
    </Link>
  </section>
);

/** A page this person may not see, or that does not exist: said the same way for both. */
export const NotYours = ({ what = "job", href = "/account/jobs", label = "My jobs" }) => (
  <Screen world="prints">
    <PageHead title={`We could not open that ${what}`} back={href} />
    <EmptyState icon="lock" title="It is not on this account" action={<Button href={href}>{label}</Button>}>
      Sign in with the email address you gave us for it.
    </EmptyState>
  </Screen>
);
