import Link from "@/components/ui/Link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadInvoice } from "@/lib/invoices-page";
import DocumentLayout from "@/components/docs/DocumentLayout";
import PaperButtons from "@/components/docs/PaperButtons";
import { Button, Icon } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoice" };
export default async function InvoiceAdmin({ params, searchParams }) {
  const staff = await requireStaff("invoices:view");
  const { id } = await params;
  const v = await loadInvoice(staff, id, (await searchParams) || {});
  if (v.notFound) notFound();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/admin/jobs/${v.requestId || v.orderId}`}
          className="inline-flex items-center gap-1 text-sm no-underline"
        >
          <Icon name="left" size={14} />
          Back to order {v.ref}
        </Link>
        <div className="flex flex-wrap gap-2">
          {v.switches.map((x) => (
            <Button key={x.label} href={`?${new URLSearchParams(x.query)}`} variant="outline" size="sm" icon="receipt">
              {x.label}
            </Button>
          ))}
          <PaperButtons href={v.paper} slip={v.slip} />
        </div>
      </div>
      <DocumentLayout {...v.doc} />
      <div className="mx-auto grid max-w-3xl gap-4 print:hidden sm:grid-cols-2">
        <div className="rounded-card bg-card p-5 shadow-sm">
          <h3 className="mb-2 !text-lg">Payments</h3>
          {v.payments.length ? (
            v.payments.map((p) => (
              <p key={p.id} className="flex justify-between border-b border-line/60 py-2 text-sm last:border-0">
                <span>{p.label}</span>
                <span>{p.amount}</span>
              </p>
            ))
          ) : (
            <p className="text-sm text-muted">None yet.</p>
          )}
        </div>
        <div className="rounded-card bg-card p-5 shadow-sm">
          <h3 className="mb-2 !text-lg">Credit notes</h3>
          {v.credits.length ? (
            v.credits.map((c) => (
              <p key={c.id} className="flex justify-between border-b border-line/60 py-2 text-sm last:border-0">
                <span>{c.label}</span>
                <span>{c.amount}</span>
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
