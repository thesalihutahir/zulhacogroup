import { requireCustomer } from "@/lib/session";
import { accountHolder, loadAccount } from "@/lib/account-data";
import PageHead from "@/components/shell/PageHead";
import { Hero, Screen } from "@/components/client/parts";
import { Button } from "@/components/ui/core";
import { Head, Item, Items } from "@/components/ui/rows";

export const metadata = { title: "My account", robots: { index: false } };

/** Account home (approved 27 Dec 2026): the one thing that needs the customer, their jobs, and what is left to pay. */
export default async function Account() {
  const me = await requireCustomer(),
    [who, a] = await Promise.all([accountHolder(), loadAccount(me)]);
  const jobs = [...a.jobs.filter((j) => j.open), ...a.jobs.filter((j) => !j.open)].slice(0, 5);
  const hero = a.hero || {
    title: "What can we make for you?",
    note: "Tell us in two short steps. We reply with a price.",
    button: "New request",
    href: "/request-quote",
  };
  return (
    <Screen world={a.world}>
      <PageHead
        title={who?.first ? `Hello, ${who.first}` : "Hello"}
        back={null}
        tools={["updates"]}
        dot={!!a.hero?.waiting}
        action={
          <Button href="/request-quote" icon="plus">
            New request
          </Button>
        }
      />
      <Hero hero={hero} />
      {jobs.length > 0 && (
        <>
          <Head
            title="My jobs"
            action={a.jobs.length > jobs.length ? { href: "/account/jobs", label: "See all" } : null}
          />
          <Items label="My jobs">
            {jobs.map((j) => (
              <JobLine key={j.id} j={j} />
            ))}
          </Items>
        </>
      )}
      {a.pay.length > 0 && (
        <>
          <Head title="To pay" />
          <Items label="To pay">
            {a.pay.map((p) => (
              <Item
                key={p.key}
                href={p.href}
                icon="wallet"
                title={p.title}
                sub={a.pay.length > 1 ? `${p.job}. ${p.sub}` : p.sub}
              />
            ))}
          </Items>
        </>
      )}
    </Screen>
  );
}

const JobLine = ({ j }) => (
  <Item
    href={`/account/jobs/${encodeURIComponent(j.ref)}`}
    icon={j.icon}
    title={j.title}
    sub={j.sub}
    status={j.status}
    statusTone={j.tone}
  />
);
