import Link from "next/link";
import { notFound } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { invoiceDoc, receiptDoc, creditDoc } from "@/lib/doc-parts";
import { verifyUrl, shortCode } from "@/lib/verify";
import { loadRequest, trackKeyFor, siteUrl } from "@/lib/api";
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
  const sp = (await searchParams) || {};
  const receipt = sp.view === "receipt" && inv.paid > 0;
  const cns = cs.docs.map(snap),
    cn = sp.view === "credit" ? cns.find((c) => c.id === sp.cn) : null;
  const payments = ps.docs.map(snap).sort((x, y) => (x.at || 0) - (y.at || 0));
  const out = outstandingMinor(inv) / 100;
  const r = inv.requestId ? await loadRequest(inv.requestId) : null;
  const payUrl = r ? `${siteUrl()}/invoice/${encodeURIComponent(inv.number)}/pay?k=${trackKeyFor(r)}` : null;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/admin/orders/${inv.orderId}`} className="inline-flex items-center gap-1 text-sm no-underline">
          <Icon name="left" size={14} />
          Back to order {inv.ref}
        </Link>
        <div className="flex flex-wrap gap-2">
          {(receipt || cn) && (
            <Button href="?" variant="outline" size="sm" icon="receipt">
              Show the invoice
            </Button>
          )}
          {inv.paid > 0 && !receipt && (
            <Button href="?view=receipt" variant="outline" size="sm" icon="receipt">
              Show the receipt
            </Button>
          )}
          {cns
            .filter((c) => c.id !== cn?.id)
            .map((c) => (
              <Button key={c.id} href={`?view=credit&cn=${c.id}`} variant="outline" size="sm" icon="receipt">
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
      ) : receipt ? (
        <DocumentLayout
          {...receiptDoc(inv, payments, settings, out, {
            url: verifyUrl("r", inv.number),
            code: shortCode("r", inv.number),
          })}
        />
      ) : (
        <DocumentLayout {...invoiceDoc(inv, settings, { outstanding: out, status: LABEL[inv.status], payUrl })} />
      )}
      <div className="mx-auto grid max-w-3xl gap-4 print:hidden sm:grid-cols-2">
        <div className="rounded-card bg-card p-5 shadow-sm">
          <h3 className="mb-2 !text-lg">Payments</h3>
          {payments.length ? (
            payments.map((p) => (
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
          {cns.length ? (
            cns.map((c) => (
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
