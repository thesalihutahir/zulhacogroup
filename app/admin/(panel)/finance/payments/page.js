import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { paystackOn } from "@/lib/paystack";
import { fmtDate } from "@/lib/format";
import PaymentsDesk from "@/components/admin/finance/PaymentsDesk";

export const dynamic = "force-dynamic";
export const metadata = { title: "Online payments" };
const ms = (v) => v?.toMillis?.() || v || 0;

export default async function Payments() {
  const me = await requireStaff("payments:view");
  const vis = visibleDivisions(me, "payments:view"),
    inScope = (d) => !vis || vis.includes(d);
  const [at, rf, ds, st, pays] = await Promise.all([
    db().collection("paymentAttempts").orderBy("createdMs", "desc").limit(150).get(),
    db().collection("refunds").orderBy("createdAt", "desc").limit(50).get(),
    db().collection("disputes").limit(50).get(),
    can(me, "finance:journals_post") ? db().collection("paystackSettlements").limit(60).get() : null,
    db().collection("payments").where("method", "==", "paystack").limit(100).get(),
  ]);
  const attempts = at.docs
    .map(snap)
    .filter((a) => inScope(a.division))
    .map((a) => ({
      reference: a.reference,
      number: a.number,
      kind: a.kind,
      method: a.method,
      amount: a.amountKobo / 100,
      fees: (a.feesKobo || 0) / 100,
      status: a.status,
      error: a.error || "",
      when: fmtDate(a.createdMs),
    }));
  const refunds = rf.docs
    .map(snap)
    .filter((r) => inScope(r.division))
    .map((r) => ({
      id: r.id,
      reference: r.reference,
      amount: r.amountKobo / 100,
      status: r.status,
      reason: r.reason,
      creditNote: r.creditNote || "",
      by: r.requestedBy,
      when: fmtDate(ms(r.createdAt)),
    }));
  const disputes = ds.docs.map(snap).map((d) => ({
    id: d.id,
    reference: d.reference,
    status: d.status || d.event,
    amount: d.amount ? d.amount / 100 : null,
    dueAt: d.dueAt ? fmtDate(Date.parse(d.dueAt)) : "",
  }));
  const settlements = st
    ? st.docs
        .map(snap)
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .map((s) => ({
          id: s.id,
          amount: s.amountKobo / 100,
          fees: s.feesKobo / 100,
          gross: s.processedKobo / 100,
          status: s.status,
          confirmed: !!s.confirmed,
          date: s.date ? fmtDate(Date.parse(s.date)) : "",
        }))
    : null;
  const refundable = can(me, "payments:refund")
    ? pays.docs
        .map(snap)
        .map((p) => ({ id: p.id, ref: p.ref, reference: p.reference, amount: p.amount, when: fmtDate(ms(p.at)) }))
    : [];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Online payments</h1>
        <p className="text-muted">
          Every Paystack payment attempt, refunds, disputes and bank settlements. Money settles straight to the company
          bank account.
        </p>
      </div>
      {!paystackOn() ? (
        <p className="rounded-2xl bg-warning-bg p-4 text-warning-fg">
          Paystack is not configured yet. Add the keys in the hosting settings (see the README).
        </p>
      ) : (
        <PaymentsDesk
          attempts={attempts}
          refunds={refunds}
          disputes={disputes}
          settlements={settlements}
          refundable={refundable}
          canResolve={can(me, "payments:record")}
        />
      )}
    </div>
  );
}
