import { requireStaff } from "@/lib/session";
import { loadPaymentsDesk } from "@/lib/finance-desks";
import PaymentsDesk from "@/components/admin/finance/PaymentsDesk";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Online payments" };

export default async function Payments() {
  const me = await requireStaff("payments:view");
  const v = await loadPaymentsDesk(me);
  return (
    <div className="space-y-5">
      <PageHead title="Paystack" sub="Online payments, refunds, disputes and payouts to the bank." />
      {!v.paystackOn && !v.issues.length ? (
        <p className="rounded-2xl bg-warning-bg p-4 text-warning-fg">
          Paystack is not configured yet. Add the keys in the hosting settings (see the README).
        </p>
      ) : (
        <PaymentsDesk
          attempts={v.attempts}
          refunds={v.refunds}
          disputes={v.disputes}
          settlements={v.settlements}
          refundable={v.refundable}
          issues={v.issues}
          canResolve={v.canResolve}
        />
      )}
    </div>
  );
}
