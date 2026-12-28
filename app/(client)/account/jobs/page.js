import { requireCustomer } from "@/lib/session";
import { loadAccount } from "@/lib/account-data";
import PageHead from "@/components/shell/PageHead";
import { Screen } from "@/components/client/parts";
import { Button, EmptyState } from "@/components/ui/core";
import { Head, Item, Items } from "@/components/ui/rows";

export const metadata = { title: "My jobs", robots: { index: false } };

/** Every request and order of this customer as one list: what is going on, then what is finished. */
export default async function Jobs() {
  const { jobs, world } = await loadAccount(await requireCustomer());
  const now = jobs.filter((j) => j.open),
    past = jobs.filter((j) => !j.open);
  const list = (items, label) => (
    <Items label={label}>
      {items.map((j) => (
        <Item
          key={j.id}
          href={`/account/jobs/${encodeURIComponent(j.ref)}`}
          icon={j.icon}
          title={j.title}
          sub={j.sub}
          status={j.status}
          statusTone={j.tone}
        />
      ))}
    </Items>
  );
  return (
    <Screen world={world}>
      <PageHead
        title="My jobs"
        back={null}
        action={
          <Button href="/request-quote" icon="plus">
            New request
          </Button>
        }
      />
      {!jobs.length && (
        <EmptyState
          icon="box"
          title="No jobs yet"
          action={
            <Button href="/request-quote" icon="plus">
              New request
            </Button>
          }
        >
          Tell us what you need and you can follow it here.
        </EmptyState>
      )}
      {now.length > 0 && list(now, "Going on now")}
      {past.length > 0 && (
        <>
          {now.length > 0 && <Head title="Finished" />}
          {list(past, "Finished")}
        </>
      )}
    </Screen>
  );
}
