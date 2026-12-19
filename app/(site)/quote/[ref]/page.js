import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequestByRef } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { paymentLines, itemRows, dayOf } from "@/lib/doc-parts";
import { siteUrl } from "@/lib/api";
import DocumentLayout from "@/components/docs/DocumentLayout";
import PrintButton from "@/components/docs/PrintButton";
import { Block } from "@/components/site/parts";
import { Button } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quote", robots: { index: false, follow: false } };

export default async function QuoteDoc({ params, searchParams }) {
  const ref = decodeURIComponent((await params).ref).toUpperCase(),
    k = (await searchParams)?.k || "";
  const r = await loadRequestByRef(ref);
  if (!r || !(await customerAuth(null, r, k)))
    return (
      <Block>
        <div className="mx-auto max-w-md text-center">
          <h1 className="mb-3 !text-3xl">We couldn’t open that quote</h1>
          <Button href="/account/jobs">My jobs</Button>
        </div>
      </Block>
    );
  const qs = (await db().collection("quotes").where("requestId", "==", r.id).get()).docs
    .map(snap)
    .filter((x) => ["sent", "accepted"].includes(x.status))
    .sort((a, b) => b.version - a.version);
  const q = qs[0],
    s = await getSettings();
  if (!q)
    return (
      <Block>
        <p className="text-center text-muted">There is no quote to show yet.</p>
      </Block>
    );
  return (
    <Block>
      <div className="mx-auto mb-4 flex max-w-3xl justify-end gap-3 print:hidden">
        <Button href={`/account/jobs/${r.ref}`} variant="ghost" size="sm" icon="left">
          Back to your job
        </Button>
        <PrintButton />
      </div>
      <DocumentLayout
        division={r.division}
        title="Quotation"
        subtitle={
          q.status === "accepted"
            ? "Accepted. Thank you."
            : `Price offer for your ${r.divisionLabel || ""} job`.replace("  ", " ")
        }
        panel={[
          ["Date", dayOf(q.sentAt || q.createdAt) || "–"],
          ["Valid until", dayOf(q.validUntil) || "–"],
          ["Status", q.status === "accepted" ? "Accepted" : "Open"],
        ]}
        to={{
          label: "Prepared for",
          lines: [r.contact?.name, r.contact?.organisation, r.contact?.phone, r.customerEmail].filter(Boolean),
        }}
        boxes={[
          ["Quote no.", r.ref],
          ["Version", `v${q.version}`],
        ]}
        side={(() => {
          const l = paymentLines(s, r.division).filter(([x]) => x);
          return l.length ? { label: "Pay into", lines: l } : null;
        })()}
        qr={
          q.status === "accepted"
            ? null
            : {
                url: `${siteUrl()}/account/jobs/${encodeURIComponent(r.ref)}`,
                caption: "Scan to open and accept this quote",
              }
        }
        rows={itemRows(q.items)}
        totals={[
          ...(q.vat
            ? [
                ["Subtotal", q.net ?? q.total],
                [`VAT`, q.vat],
              ]
            : []),
          ["Total", q.total, true],
        ]}
        notes={q.notes}
        thanks="Thank you for choosing us"
        terms="This quotation is an offer, not an invoice. Once you accept it, we send an invoice to pay before work starts."
      />
    </Block>
  );
}
