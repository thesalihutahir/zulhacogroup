import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequestByRef } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { fromLines, paymentLines, contactLines, itemRows, docDate } from "@/lib/doc-parts";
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
        number={`${r.ref} · v${q.version}`}
        from={fromLines(s)}
        to={{
          label: "Prepared for",
          lines: [r.contact?.name, r.contact?.organisation, r.contact?.phone, r.customerEmail].filter(Boolean),
        }}
        meta={[
          ["Reference", r.ref],
          ["Division", r.divisionLabel],
          ["Valid until", q.validUntil ? docDate(new Date(q.validUntil + 3600000).toISOString().slice(0, 10)) : "–"],
          ["Status", q.status === "accepted" ? "Accepted" : "Open"],
        ]}
        rows={itemRows(q.items)}
        totals={[["Total", q.total, true]]}
        notes={q.notes}
        date={q.createdAt ? docDate(new Date(q.createdAt + 3600000).toISOString().slice(0, 10)) : undefined}
        contact={contactLines(s)}
        payment={paymentLines(s, r.division)}
        terms="This quotation is an offer, not an invoice. Once you accept it, we send an invoice to pay before work starts."
      />
    </Block>
  );
}
