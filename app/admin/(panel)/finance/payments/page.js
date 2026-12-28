import { requireStaff } from "@/lib/session";
import { loadPaystack } from "@/lib/paystack-page";
import PageHead from "@/components/shell/PageHead";
import { Badge } from "@/components/ui/core";
import { Hero } from "@/components/admin/money/Hero";
import Refresh from "@/components/admin/money/Refresh";
import PaystackDesk from "@/components/admin/money/PaystackDesk";

export const dynamic = "force-dynamic";
export const metadata = { title: "Paystack" };

/** Paystack, live (approved 27 Dec 2026): what is available now, payments in, money sent out, and payouts to the bank. */
export default async function Paystack() {
  const me = await requireStaff("payments:view");
  const d = await loadPaystack(me);
  const actions = [
    ...(d.canSend ? [{ href: "/admin/money/send", icon: "arrow-out", label: "Send money" }] : []),
    ...(d.canRefund ? [{ href: "/admin/money/refund", icon: "refresh", label: "Refund" }] : []),
  ];
  return (
    <div>
      <PageHead title="Paystack" back="/admin/money" />
      <div className="max-w-3xl">
        {!d.paystackOn ? (
          <p className="mb-3 rounded-card bg-warning-bg p-4 text-warning-fg">
            Paystack is not connected yet. Its key goes in the hosting settings.
          </p>
        ) : (
          d.balance && (
            <Hero label="Available now" value={d.balance.error ? undefined : d.balance.amount} action={actions}>
              <span>{d.balance.error || `Updated ${d.balance.when}`}</span>
              <Refresh plain />
            </Hero>
          )
        )}
        {d.test && (
          <p className="mb-3 px-1">
            <Badge tone="warning">Test mode: no real money moves</Badge>
          </p>
        )}
        <PaystackDesk needs={d.needs} tabs={d.tabs} silent={d.silent} email={d.email} />
      </div>
    </div>
  );
}
