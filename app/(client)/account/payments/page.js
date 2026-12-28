import { requireCustomer } from "@/lib/session";
import { loadAccount } from "@/lib/account-data";
import { naira } from "@/lib/format";
import { PaperMenu } from "@/components/docs/PaperButtons";
import PageHead from "@/components/shell/PageHead";
import { Screen } from "@/components/client/parts";
import { EmptyState } from "@/components/ui/core";
import { Head, Item, Items, Money } from "@/components/ui/rows";

export const metadata = { title: "Payments", robots: { index: false } };
const PART = { deposit: "First payment", balance: "Balance", full: "Full payment" };

/** What is left to pay, then every invoice with its receipt. */
export default async function Payments() {
  const a = await loadAccount(await requireCustomer());
  const left = a.pay.reduce((s, p) => s + p.amount, 0),
    title = Object.fromEntries(a.jobs.map((j) => [j.ref, j.title]));
  return (
    <Screen world={a.world}>
      <PageHead title="Payments" back={null} />
      <section className="rounded-[28px] bg-band p-[22px] text-on-band shadow-nav lg:p-7">
        <p className="text-[13px] text-on-band/75">Left to pay</p>
        <Money value={left} className="mt-1 block text-[40px]" />
        {!left && <p className="mt-1 text-[13px] text-on-band/75">You have nothing to pay.</p>}
      </section>
      {a.pay.length > 0 && (
        <>
          <Head title="To pay" />
          <Items label="To pay">
            {a.pay.map((p) => (
              <Item key={p.key} href={p.href} icon="wallet" title={p.title} sub={`${p.job}. ${p.sub}`} />
            ))}
          </Items>
        </>
      )}
      <div className="mb-3 mt-6 flex items-center justify-between gap-3 px-1">
        <h2 className="!text-[19px] !font-bold !tracking-[-0.025em]">Invoices and receipts</h2>
        {a.invoices.length > 0 && (
          <PaperMenu
            href="/api/papers/customer/me"
            icon="file"
            label="My statement"
            className="!border-card !bg-card"
          />
        )}
      </div>
      {a.invoices.length ? (
        <Items label="Invoices and receipts">
          {a.invoices.map((i) => (
            <Item
              key={i.id}
              href={`/invoice/${encodeURIComponent(i.number)}${i.out <= 0 && i.paid > 0 ? "?view=receipt" : ""}`}
              icon="receipt"
              title={title[i.ref] || i.number}
              sub={`${PART[i.kind] || "Invoice"}, ${i.date}`}
              value={naira(i.total)}
              status={i.status}
              statusTone={i.tone}
            />
          ))}
        </Items>
      ) : (
        <EmptyState icon="receipt" title="No invoices yet">
          They show here once you accept a price.
        </EmptyState>
      )}
    </Screen>
  );
}
