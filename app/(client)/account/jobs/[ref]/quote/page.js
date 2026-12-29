import { redirect } from "next/navigation";
import { loadClientJob } from "@/lib/client-job";
import { dayMonth } from "@/lib/core/client-view.js";
import { depositDue, pricingRules } from "@/lib/core/pricing.js";
import { naira } from "@/lib/format";
import PageHead from "@/components/shell/PageHead";
import { QuoteButtons } from "@/components/client/JobButtons";
import { NotYours, Screen } from "@/components/client/parts";
import { Money } from "@/components/ui/rows";
import { Hint, Lines } from "@/components/admin/jobs/parts";
import { privateMeta } from "@/lib/seo";

export const metadata = privateMeta("quote", "Your price");

/** The price to accept: the figure, what it covers, and two buttons. */
export default async function QuotePage({ params }) {
  const d = await loadClientJob((await params).ref, "/quote");
  if (!d) return <NotYours />;
  const back = `/account/jobs/${encodeURIComponent(d.r.ref)}`,
    q = d.quote;
  if (!d.job.quote) redirect(q && q.status !== "rejected" ? `/quote/${encodeURIComponent(d.r.ref)}` : back);
  const start = depositDue(q.total, {
    ...pricingRules(d.settings.pricingRules),
    ...(d.settings.depositPercent ? { depositPct: d.settings.depositPercent } : {}),
  });
  return (
    <Screen world={d.r.division}>
      <PageHead title="Your price" sub={d.job.title} back={back} />
      <div className="space-y-3 pb-24 sm:pb-0">
        <section className="rounded-[28px] bg-band p-[22px] text-on-band shadow-nav lg:p-7">
          <p className="text-[13px] text-on-band/75">Total</p>
          <Money value={q.total} className="mt-1 block text-[40px]" />
          {q.validUntil && (
            <p className="mt-1 text-[13px] text-on-band/75">This price is good until {dayMonth(q.validUntil)}</p>
          )}
        </section>
        <section className="rounded-card bg-card p-[18px] shadow-sm">
          <Lines
            rows={[
              ...q.items.map((i, n) => [
                <span key={n}>
                  <span className="block text-fg">{i.description}</span>
                  {Number(i.qty) > 1 && (
                    <span className="block text-[13px]">
                      {Number(i.qty).toLocaleString("en-NG")} at {naira(i.unitPrice)} each
                    </span>
                  )}
                </span>,
                naira(i.qty * i.unitPrice),
              ]),
              q.vat ? ["VAT", naira(q.vat)] : null,
              ["Total", naira(q.total), true],
            ].filter(Boolean)}
          />
          {q.notes && <p className="mt-4 whitespace-pre-wrap text-sm text-muted">{q.notes}</p>}
        </section>
        <Hint className="px-1">
          {start < q.total
            ? `${naira(start)} starts the work. You pay the rest when it is ready.`
            : "You pay this once to start the work."}
        </Hint>
        <QuoteButtons refCode={d.r.ref} quoteId={q.id} total={q.total} back={back} />
      </div>
    </Screen>
  );
}
