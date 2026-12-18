import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequest } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { fromMinor } from "@/lib/core/ledger.js";
import { fromLines, bankFooter, itemRows } from "@/lib/doc-parts";
import { statusTone } from "@/lib/status";
import DocumentLayout from "@/components/docs/DocumentLayout";
import PrintButton from "@/components/docs/PrintButton";
import PayInvoiceButton from "@/components/docs/PayInvoiceButton";
import { Block } from "@/components/site/parts";
import { Badge, Button } from "@/components/ui/core";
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
      <Block>
        <div className="mx-auto max-w-md text-center">
          <h1 className="mb-3 !text-3xl">We couldn’t open that invoice</h1>
          <p className="mb-6 text-muted">The link may be incomplete or out of date.</p>
          <Button href="/track" icon="arrow">
            Get a tracking link
          </Button>
        </div>
      </Block>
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
  return (
    <Block>
      <div className="mx-auto mb-4 flex max-w-3xl flex-wrap items-center justify-between gap-3 print:hidden">
        <Badge tone={statusTone("invoice", inv.status)} dot>
          {LABEL[inv.status]}
        </Badge>
        <PrintButton />
      </div>
      {q?.paid && (
        <p className="mx-auto mb-4 max-w-3xl rounded-2xl bg-info-bg p-4 text-info-fg print:hidden">
          Thank you. We are confirming your payment. This page updates once it is received.
        </p>
      )}
      <DocumentLayout
        title="Invoice"
        number={inv.number}
        from={fromLines(settings)}
        to={{
          lines: [inv.customer?.name, inv.customer?.organisation, inv.customer?.phone, inv.customerEmail].filter(
            Boolean
          ),
        }}
        meta={[
          ["Order", inv.ref],
          ["Issued", new Date(inv.createdMs + 3600000).toISOString().slice(0, 10)],
          ["Due", inv.dueDate || "On receipt"],
          ["Status", LABEL[inv.status]],
        ]}
        rows={itemRows(inv.items)}
        totals={totals}
        notes={inv.notes}
        footer={bankFooter(settings)}
      />
      {["issued", "part_paid"].includes(inv.status) && out > 0 && (
        <div className="mx-auto mt-6 max-w-3xl print:hidden">
          <PayInvoiceButton number={inv.number} k={k} amount={naira(out)} />
        </div>
      )}
    </Block>
  );
}
