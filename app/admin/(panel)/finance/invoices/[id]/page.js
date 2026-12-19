import Link from "next/link";
import { notFound } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { fromLines, paymentLines, contactLines, itemRows, docDate, receiptDoc } from "@/lib/doc-parts";
import { fmtDate, naira } from "@/lib/format";
import DocumentLayout from "@/components/docs/DocumentLayout";
import PrintButton from "@/components/docs/PrintButton";
import { Button, Icon } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoice" };
const LABEL = { issued: "Unpaid", part_paid: "Part paid", paid: "Paid", void: "Void" };
export default async function InvoiceAdmin({ params, searchParams }) {
  const staff = await requireStaff("invoices:view");
  const { id } = await params,
    d = await db().collection("invoices").doc(id).get();
  if (!d.exists || !can(staff, "invoices:view", d.data().division)) notFound();
  const inv = snap(d),
    settings = await getSettings();
  const [ps, cs] = await Promise.all([
    db().collection("payments").where("invoiceId", "==", id).get(),
    db().collection("creditNotes").where("invoiceId", "==", id).get(),
  ]);
  const receipt = (await searchParams)?.view === "receipt" && inv.paid > 0;
  const out = outstandingMinor(inv) / 100,
    totals = [
      ["Subtotal", inv.net],
      ...(inv.vat ? [[`VAT (${inv.vatRate}%)`, inv.vat]] : []),
      ["Total", inv.total],
      ...(inv.paid ? [["Paid", inv.paid]] : []),
      ...(inv.credited ? [["Credit notes", inv.credited]] : []),
      ["Amount due", out, true],
    ];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/admin/orders/${inv.orderId}`} className="inline-flex items-center gap-1 text-sm no-underline">
          <Icon name="left" size={14} />
          Back to order {inv.ref}
        </Link>
        <div className="flex flex-wrap gap-2">
          {inv.paid > 0 && (
            <Button href={receipt ? `?` : `?view=receipt`} variant="outline" size="sm" icon="receipt">
              {receipt ? "Show the invoice" : "Show the receipt"}
            </Button>
          )}
          <PrintButton />
        </div>
      </div>
      {receipt ? (
        <DocumentLayout {...receiptDoc(inv, ps.docs.map(snap), settings, out)} />
      ) : (
        <DocumentLayout
          division={inv.division}
          title="Invoice"
          number={inv.number}
          date={fmtDate(inv.createdMs).split(",")[0]}
          from={fromLines(settings)}
          to={{
            lines: [inv.customer?.name, inv.customer?.organisation, inv.customer?.phone, inv.customerEmail].filter(
              Boolean
            ),
          }}
          meta={[
            ["Order", inv.ref],
            ["Issued", fmtDate(inv.createdMs).split(",")[0]],
            ["Due", docDate(inv.dueDate) || "On receipt"],
            ["Status", LABEL[inv.status]],
          ]}
          rows={itemRows(inv.items)}
          totals={totals}
          notes={inv.notes}
          payment={paymentLines(settings, inv.division, inv.number)}
          contact={contactLines(settings)}
          terms="Please use the invoice number as your payment reference. Work starts once the deposit or full payment is received."
        />
      )}
      <div className="mx-auto grid max-w-3xl gap-4 print:hidden sm:grid-cols-2">
        <div className="rounded-card bg-card p-5 shadow-sm">
          <h3 className="mb-2 !text-lg">Payments</h3>
          {ps.docs.length ? (
            ps.docs.map(snap).map((p) => (
              <p key={p.id} className="flex justify-between border-b border-line/60 py-2 text-sm last:border-0">
                <span>
                  {p.method}
                  {p.reference ? ` · ${p.reference}` : ""}
                </span>
                <span>{naira(p.amount)}</span>
              </p>
            ))
          ) : (
            <p className="text-sm text-muted">None yet.</p>
          )}
        </div>
        <div className="rounded-card bg-card p-5 shadow-sm">
          <h3 className="mb-2 !text-lg">Credit notes</h3>
          {cs.docs.length ? (
            cs.docs.map(snap).map((c) => (
              <p key={c.id} className="flex justify-between border-b border-line/60 py-2 text-sm last:border-0">
                <span>
                  {c.number} · {c.reason}
                </span>
                <span>{naira(c.total)}</span>
              </p>
            ))
          ) : (
            <p className="text-sm text-muted">None.</p>
          )}
        </div>
      </div>
    </div>
  );
}
