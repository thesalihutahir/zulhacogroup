import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequestByRef } from "@/lib/api";
import { quoteDoc } from "@/lib/doc-parts";
import { siteUrl } from "@/lib/api";
import DocumentLayout from "@/components/docs/DocumentLayout";
import PaperButtons from "@/components/docs/PaperButtons";
import PageHead from "@/components/shell/PageHead";
import { NotYours, Screen } from "@/components/client/parts";
import { EmptyState } from "@/components/ui/core";
import { accountHolder } from "@/lib/account-data";
import { naira } from "@/lib/format";
import { privateMeta } from "@/lib/seo";

export const metadata = privateMeta("quote", "Quote");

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
  const q = qs[0];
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
        <PaperButtons
          href={`/api/papers/quote/${encodeURIComponent(r.ref)}${k ? `?k=${encodeURIComponent(k)}` : ""}`}
        />
      </div>
      <DocumentLayout {...quoteDoc(q, r, `${siteUrl()}/account/jobs/${encodeURIComponent(r.ref)}`)} />
    </Screen>
  );
}
