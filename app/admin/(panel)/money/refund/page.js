import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadRefund } from "@/lib/paystack-page";
import { naira } from "@/lib/format";
import PageHead from "@/components/shell/PageHead";
import { EmptyState } from "@/components/ui/core";
import { Item, Items } from "@/components/ui/rows";
import RefundForm from "@/components/admin/money/RefundForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Refund a payment" };

/** Return a customer's online payment (approved 27 Dec 2026). Another person approves it before any money moves; the
 *  CEO and the CFO confirm their own instead. */
export default async function Refund({ searchParams }) {
  const { payment = "" } = await searchParams,
    me = await requireStaff();
  const d = await loadRefund(me, String(payment));
  if (!d) redirect("/admin?denied=1");
  if (d.missing) redirect("/admin/money/refund");
  return (
    <div>
      <PageHead
        title="Refund a payment"
        sub={d.payment ? `${d.payment.name}, ${d.payment.sub}` : "Which payment?"}
        back={d.payment ? "/admin/money/refund" : "/admin/finance/payments"}
      />
      <div className="max-w-2xl">
        {d.payment ? (
          <RefundForm {...d} />
        ) : d.payments.length ? (
          <Items label="Online payments">
            {d.payments.map((p) => (
              <Item
                key={p.id}
                href={`/admin/money/refund?payment=${encodeURIComponent(p.id)}`}
                icon="arrow-in"
                title={p.name}
                sub={p.sub}
                value={naira(p.amount)}
              />
            ))}
          </Items>
        ) : (
          <EmptyState icon="card" title="Nothing to refund">
            Online payments show here. Cash and bank transfers are returned by hand and recorded with a credit note.
          </EmptyState>
        )}
      </div>
    </div>
  );
}
