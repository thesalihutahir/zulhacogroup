import { requireStaff } from "@/lib/session";
import { loadPaymentsDesk } from "@/lib/finance-desks";
import PaymentsDesk from "@/components/admin/finance/PaymentsDesk";

export const dynamic = "force-dynamic";
export const metadata = { title: "Online payments" };

export default async function Payments() {
  const me = await requireStaff("payments:view");
  const v = await loadPaymentsDesk(me);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Online payments
        </h1>
        <p className="text-muted">
          Every Paystack payment attempt, refunds, disputes and bank settlements. Money settles straight to the company
          bank account.
        </p>
      </div>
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
