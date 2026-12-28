import { requireCustomer } from "@/lib/session";
import { loadAccount } from "@/lib/account-data";
import { noticesFor } from "@/lib/customer-notices";
import AlertSettings from "@/components/AlertSettings";
import { happenings } from "@/lib/core/client-view.js";
import { fmtWhen } from "@/lib/format";
import PageHead from "@/components/shell/PageHead";
import { Screen } from "@/components/client/parts";
import { EmptyState } from "@/components/ui/core";
import { Item, Items } from "@/components/ui/rows";

export const metadata = { title: "Notifications", robots: { index: false } };

/** Behind the bell: reminders and what happened on this customer's jobs, newest first. */
export default async function Updates() {
  const me = await requireCustomer(),
    [a, notices] = await Promise.all([loadAccount(me), noticesFor(me.email)]),
    list = [...notices, ...happenings(a.history)].sort((x, y) => y.at - x.at).slice(0, 40);
  return (
    <Screen world={a.world}>
      <PageHead title="Notifications" sub="On all your jobs, newest first" back="/account" />
      <div className="mb-3">
        <AlertSettings pushOnly />
      </div>
      {list.length ? (
        <Items label="Notifications">
          {list.map((h) => (
            <Item key={h.key} href={h.href} icon={h.icon} title={h.title} sub={`${h.job}, ${fmtWhen(h.at)}`} />
          ))}
        </Items>
      ) : (
        <EmptyState icon="bell" title="Nothing yet">
          News and reminders about your price, proof and collection show here.
        </EmptyState>
      )}
    </Screen>
  );
}
