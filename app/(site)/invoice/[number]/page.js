import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequest, trackKeyFor, siteUrl } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { fromMinor } from "@/lib/core/ledger.js";
import { invoiceDoc, receiptDoc, creditDoc } from "@/lib/doc-parts";
import { verifyUrl, shortCode, collectText } from "@/lib/verify";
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
  const showReceipt = q?.view === "receipt" && inv.paid > 0;
  const payments = showReceipt
    ? (await db().collection("payments").where("invoiceId", "==", inv.id).get()).docs
        .map(snap)
        .sort((x, y) => (x.at || 0) - (y.at || 0))
    : [];
  const cns = (await db().collection("creditNotes").where("invoiceId", "==", inv.id).get()).docs.map(snap);
  const cn = q?.view === "credit" ? cns.find((c) => c.id === q.cn) : null;
  const payUrl = `${siteUrl()}/invoice/${encodeURIComponent(inv.number)}/pay?k=${trackKeyFor(r)}`;
  const here = (v, id) =>
    `/invoice/${encodeURIComponent(inv.number)}?${new URLSearchParams({ ...(k ? { k } : {}), ...(v ? { view: v } : {}), ...(id ? { cn: id } : {}) })}`;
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
          {(showReceipt || cn) && (
            <Button href={here("")} variant="outline" size="sm" icon="receipt">
              Show the invoice
            </Button>
          )}
          {inv.paid > 0 && !showReceipt && (
            <Button href={here("receipt")} variant="outline" size="sm" icon="receipt">
              Show the receipt
            </Button>
          )}
          {cns
            .filter((c) => c.id !== cn?.id)
            .map((c) => (
              <Button key={c.id} href={here("credit", c.id)} variant="outline" size="sm" icon="receipt">
                Credit note {c.number}
              </Button>
            ))}
          <PrintButton />
        </div>
      </div>
      {cn ? (
        <DocumentLayout
          {...creditDoc(cn, inv, settings, { url: verifyUrl("c", cn.number), code: shortCode("c", cn.number) })}
        />
      ) : showReceipt ? (
        <DocumentLayout
          {...receiptDoc(inv, payments, settings, out, {
            url: verifyUrl("r", inv.number),
            code: shortCode("r", inv.number),
            collect: collectText(inv.ref),
          })}
        />
      ) : (
        <DocumentLayout {...invoiceDoc(inv, settings, { outstanding: out, status: LABEL[inv.status], payUrl })} />
      )}
    </div>
  );
}
