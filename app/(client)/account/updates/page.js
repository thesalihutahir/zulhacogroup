import { requireCustomer } from "@/lib/session";
import { loadAccount } from "@/lib/account-data";
import { happenings } from "@/lib/core/client-view.js";
import { fmtWhen } from "@/lib/format";
import PageHead from "@/components/shell/PageHead";
import { Screen } from "@/components/client/parts";
import { EmptyState } from "@/components/ui/core";
import { Item, Items } from "@/components/ui/rows";

export const metadata = { title: "What happened", robots: { index: false } };

/** Behind the bell: what happened on this customer's jobs, newest first. */
export default async function Updates() {
  const a = await loadAccount(await requireCustomer()),
    list = happenings(a.history);
  return (
    <Screen world={a.world}>
      <PageHead title="What happened" sub="On all your jobs, newest first" back="/account" />
      {list.length ? (
        <Items label="What happened">
          {list.map((h) => (
            <Item key={h.key} href={h.href} icon={h.icon} title={h.title} sub={`${h.job}, ${fmtWhen(h.at)}`} />
          ))}
        </Items>
      ) : (
        <EmptyState icon="bell" title="Nothing yet">
          News about your price, proof and collection shows here.
        </EmptyState>
      )}
    </Screen>
  );
}
