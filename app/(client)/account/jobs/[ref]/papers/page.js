import { loadClientJob } from "@/lib/client-job";
import PageHead from "@/components/shell/PageHead";
import { NotYours, Screen } from "@/components/client/parts";
import { PaperRows, paperCount } from "@/components/client/papers";
import { EmptyState } from "@/components/ui/core";
import { Items } from "@/components/ui/rows";
import { privateMeta } from "@/lib/seo";

export const metadata = privateMeta("job", "Receipts and quote");

export default async function Papers({ params }) {
  const d = await loadClientJob((await params).ref, "/papers");
  if (!d) return <NotYours />;
  return (
    <Screen world={d.r.division}>
      <PageHead title="Receipts and quote" sub={d.job.title} back={`/account/jobs/${encodeURIComponent(d.r.ref)}`} />
      {paperCount(d) ? (
        <Items label="Papers">
          <PaperRows job={d} />
        </Items>
      ) : (
        <EmptyState icon="receipt" title="No papers yet">
          Your quote, invoices and receipts show here.
        </EmptyState>
      )}
    </Screen>
  );
}
