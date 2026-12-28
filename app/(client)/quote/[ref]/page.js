import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequestByRef } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { paymentLines, itemRows, dayOf } from "@/lib/doc-parts";
import { siteUrl } from "@/lib/api";
import DocumentLayout from "@/components/docs/DocumentLayout";
import PrintButton from "@/components/docs/PrintButton";
import PageHead from "@/components/shell/PageHead";
import { NotYours, Screen } from "@/components/client/parts";
import { EmptyState } from "@/components/ui/core";
import { accountHolder } from "@/lib/account-data";
import { naira } from "@/lib/format";

export const metadata = { title: "Quote", robots: { index: false, follow: false } };

export default async function QuoteDoc({ params, searchParams }) {
  const ref = decodeURIComponent((await params).ref).toUpperCase(),
    k = (await searchParams)?.k || "";
  const r = await loadRequestByRef(ref);
  if (!r || !(await customerAuth(null, r, k))) return <NotYours what="quote" />;
  const me = await accountHolder(),
    back = me && me.email === r.customerEmail ? `/account/jobs/${encodeURIComponent(r.ref)}/papers` : false;
  const qs = (await db().collection("quotes").where("requestId", "==", r.id).get()).docs
    .map(snap)
    .filter((x) => ["sent", "accepted"].includes(x.status))
    .sort((a, b) => b.version - a.version);
  const q = qs[0],
    s = await getSettings();
  if (!q)
    return (
      <Screen world={r.division}>
        <PageHead title="Quote" sub={r.ref} back={back} />
        <EmptyState icon="quote" title="No quote yet">
          We are working out your price.
        </EmptyState>
      </Screen>
    );
  return (
    <Screen world={r.division} wide>
      <PageHead title="Quote" sub={`${r.ref}, ${naira(q.total)}`} back={back} />
      <div className="mb-4 print:hidden">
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
    </Screen>
  );
}
