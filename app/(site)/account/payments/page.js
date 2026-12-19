import { requireCustomer } from "@/lib/session";
import { loadAccount } from "@/lib/account-data";
import { PageHeader, HeroCard, Figure, FilterChips, RowList, Row } from "@/components/ui/app";
import { EmptyState } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payments", robots: { index: false } };
const FILTERS = [
  ["due", "To pay"],
  ["paid", "Paid"],
  ["all", "All"],
];
const money = (n) => "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 });

/** What the customer owes and has paid, invoice by invoice. */
export default async function Payments({ searchParams }) {
  const me = await requireCustomer();
  const q = (await searchParams)?.f;
  const f = FILTERS.some(([k]) => k === q) ? q : "due";
  const { invoices } = await loadAccount(me);
  const due = invoices.filter((i) => i.outstanding > 0);
  const owed = due.reduce((s, i) => s + i.outstanding, 0);
  const count = { due: due.length, paid: invoices.length - due.length, all: invoices.length };
  const shown = f === "all" ? invoices : f === "due" ? due : invoices.filter((i) => i.outstanding <= 0);
  return (
    <div className="wrap max-w-3xl pb-10 pt-4">
      <PageHeader title="Payments" sub="Your invoices and what is left to pay." />
      <HeroCard>
        <p className="text-sm text-on-band/75">Outstanding</p>
        <Figure value={owed} format="naira" size="xl" />
        <p className="mt-1 text-on-band/80">
          {due.length
            ? `${due.length} invoice${due.length > 1 ? "s" : ""} to pay`
            : "Nothing to pay right now."}
        </p>
      </HeroCard>
      <FilterChips
        className="mb-4 mt-6"
        label="Show invoices"
        items={FILTERS.map(([k, l]) => ({
          href: k === "due" ? "/account/payments" : `/account/payments?f=${k}`,
          label: l,
          active: f === k,
          count: count[k],
        }))}
      />
      {shown.length ? (
        <RowList label="Invoices">
          {shown.map((i) => (
            <Row
              key={i.id}
              href={`/invoice/${encodeURIComponent(i.number)}`}
              icon="receipt"
              title={i.number}
              sub={i.outstanding > 0 && i.due ? `Due ${i.due}` : i.date}
              value={money(i.outstanding > 0 ? i.outstanding : i.total)}
              status={i.status}
              tone={i.tone}
            />
          ))}
        </RowList>
      ) : (
        <EmptyState icon="receipt" title="No invoices here">
          Invoices appear once a quote is accepted.
        </EmptyState>
      )}
    </div>
  );
}
