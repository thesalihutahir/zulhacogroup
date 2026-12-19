import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequest } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { fromMinor } from "@/lib/core/ledger.js";
import { fromLines, paymentLines, contactLines, itemRows, docDate, receiptDoc } from "@/lib/doc-parts";
import DocumentLayout from "@/components/docs/DocumentLayout";
import PrintButton from "@/components/docs/PrintButton";
import PayInvoiceButton from "@/components/docs/PayInvoiceButton";
import { Button } from "@/components/ui/core";
import { HeroCard, Figure } from "@/components/ui/app";
import { naira } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoice", robots: { index: false, follow: false } };
const LABEL = { issued: "Unpaid", part_paid: "Part paid", paid: "Paid", void: "Void" };

export default async function InvoicePage({ params, searchParams }) {
  const number = decodeURIComponent((await params).number),
    q = await searchParams,
    k = q?.k || "";
  const s = await db().collection("invoices").where("number", "==", number).limit(1).get();
  const inv = s.empty ? null : snap(s.docs[0]),
    r = inv ? await loadRequest(inv.requestId) : null;
  if (!inv || !r || !(await customerAuth(null, r, k)))
    return (
      <div className="wrap pb-10 pt-8">
        <div className="mx-auto max-w-md rounded-card bg-card p-6 text-center shadow-sm">
          <h1 className="mb-2 !text-xl !font-semibold">We couldn’t open that invoice</h1>
          <p className="mb-6 text-muted">Sign in with the email address on the invoice to see it.</p>
          <Button href="/account/payments">My payments</Button>
        </div>
      </div>
    );
  const settings = await getSettings(),
    out = fromMinor(outstandingMinor(inv));
  const totals = [
    ["Subtotal", inv.net],
    ...(inv.vat ? [[`VAT (${inv.vatRate}%)`, inv.vat]] : []),
    ["Total", inv.total],
    ...(inv.paid ? [["Paid", inv.paid]] : []),
    ...(inv.credited ? [["Credit notes", inv.credited]] : []),
    ["Amount due", out, true],
  ];
  const showReceipt = q?.view === "receipt" && inv.paid > 0;
  const payments = showReceipt
    ? (await db().collection("payments").where("invoiceId", "==", inv.id).get()).docs.map(snap)
    : [];
  const here = (v) =>
    `/invoice/${encodeURIComponent(inv.number)}?${new URLSearchParams({ ...(k ? { k } : {}), ...(v ? { view: v } : {}) })}`;
  return (
    <div className="wrap pb-10 pt-4">
      <div className="mx-auto mb-4 max-w-3xl space-y-3 print:hidden">
        <HeroCard>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-on-band/75">Invoice {inv.number}</p>
              <p className="mt-1 text-sm text-on-band/75">Amount due</p>
              <Figure value={out} format="naira" />
            </div>
            <span className="rounded-full bg-on-band/15 px-3 py-1 text-sm font-medium">{LABEL[inv.status]}</span>
          </div>
          {inv.dueDate && <p className="mt-2 text-sm text-on-band/80">Due {inv.dueDate}</p>}
          {["issued", "part_paid"].includes(inv.status) && out > 0 && (
            <div className="mt-4">
              <PayInvoiceButton number={inv.number} k={k} amount={naira(out)} onBand />
            </div>
          )}
        </HeroCard>
        {q?.paid && (
          <p className="rounded-card bg-info-bg p-4 text-info-fg">
            Thank you. We are confirming your payment. This page updates once it is received.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {inv.paid > 0 && (
            <Button href={here(showReceipt ? "" : "receipt")} variant="outline" size="sm" icon="receipt">
              {showReceipt ? "Show the invoice" : "Show the receipt"}
            </Button>
          )}
          <PrintButton />
        </div>
      </div>
      {showReceipt ? (
        <DocumentLayout {...receiptDoc(inv, payments, settings, out)} />
      ) : (
        <DocumentLayout
          division={inv.division || r.division}
          title="Invoice"
          number={inv.number}
          date={docDate(new Date(inv.createdMs + 3600000).toISOString().slice(0, 10))}
          from={fromLines(settings)}
          to={{
            lines: [inv.customer?.name, inv.customer?.organisation, inv.customer?.phone, inv.customerEmail].filter(
              Boolean
            ),
          }}
          meta={[
            ["Order", inv.ref],
            ["Issued", docDate(new Date(inv.createdMs + 3600000).toISOString().slice(0, 10))],
            ["Due", docDate(inv.dueDate) || "On receipt"],
            ["Status", LABEL[inv.status]],
          ]}
          rows={itemRows(inv.items)}
          totals={totals}
          notes={inv.notes}
          payment={paymentLines(settings, inv.division || r.division, inv.number)}
          contact={contactLines(settings)}
          terms="Please use the invoice number as your payment reference. Work starts once the deposit or full payment is received."
        />
      )}
    </div>
  );
}
