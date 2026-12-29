import { db } from "@/lib/firebase-admin";
import { loadClientJob } from "@/lib/client-job";
import { JOB_STEPS } from "@/lib/core/job-flow.js";
import { dayMonth } from "@/lib/core/client-view.js";
import { naira } from "@/lib/format";
import { qrSvg } from "@/lib/qr";
import { collectText, verifyUrl } from "@/lib/verify";
import PageHead from "@/components/shell/PageHead";
import FeedbackForm from "@/components/site/FeedbackForm";
import { GotIt, PayRest } from "@/components/client/JobButtons";
import { NotYours, Screen } from "@/components/client/parts";
import { paperCount } from "@/components/client/papers";
import { StepTracker } from "@/components/ui/app";
import { Item, Items } from "@/components/ui/rows";
import { Hint } from "@/components/admin/jobs/parts";
import { privateMeta } from "@/lib/seo";
import { replyWithin } from "@/lib/core/hours-view.js";

export const metadata = privateMeta("job", "Your job");
const card = "rounded-card bg-card p-[18px] shadow-sm";

/** One job in the customer's account (approved 27 Dec 2026): the steps, and a short list of what they can open.
 *  Ready turns the top into the collection code. */
export default async function JobPage({ params }) {
  const d = await loadClientJob((await params).ref);
  if (!d) return <NotYours />;
  const { r, order, job, step, invoices, proof, settings } = d,
    here = `/account/jobs/${encodeURIComponent(r.ref)}`;
  const ready = step.step === "ready" && !step.stopped && !step.held,
    done = step.step === "done";
  const asked = done && !(await db().collection("testimonials").doc(r.id).get()).exists;
  const receipt = invoices.filter((i) => i.paid > 0).pop(),
    papers = paperCount(d);
  const steps = !step.stopped && (
    <section className={`${card} mb-3`}>
      <StepTracker steps={JOB_STEPS.map((s) => s.label)} current={step.index} className="-mx-2" />
    </section>
  );
  const rows = [
    step.step === "request" && !step.stopped && (
      <Item key="wait" icon="clock" title="We are working out your price" sub="We tell you as soon as it is ready" />
    ),
    job.quote && (
      <Item
        key="quote"
        href={`${here}/quote`}
        icon="quote"
        tone="warning"
        title={`Your price is ${naira(job.quote.total)}`}
        sub="Waiting for you"
      />
    ),
    proof && !ready && !done && (
      <Item
        key="proof"
        href={`${here}/proof`}
        icon="image"
        tone={job.proof ? "warning" : ""}
        title={`Proof ${proof.n}`}
        sub={job.proof ? "Waiting for you" : step.step === "design" ? "We are changing it" : "You approved it"}
      />
    ),
    order && !step.stopped && job.owed > 0 && (
      <PayRest
        key="pay"
        refCode={r.ref}
        href={job.invoice ? `/invoice/${encodeURIComponent(job.invoice.number)}/pay` : null}
        tone={step.step === "payment" ? "warning" : ""}
        title={`${naira(job.owed)} left to pay`}
        sub={
          job.paid > 0
            ? `${naira(job.paid)} already paid`
            : job.invoice && job.invoice.out < job.owed
              ? `${naira(job.invoice.out)} starts the work`
              : "Pay it to start the work"
        }
      />
    ),
    order && job.paid > 0 && job.owed <= 0 && (
      <Item
        key="paid"
        href={receipt ? `/invoice/${encodeURIComponent(receipt.number)}?view=receipt` : null}
        icon="success"
        tone="success"
        title="Fully paid"
        sub={`${naira(job.paid)}${receipt ? `, receipt ${receipt.number}` : ""}`}
      />
    ),
    ready && settings.address && (
      <Item
        key="map"
        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address)}`}
        icon="map"
        title="Where to collect"
        sub="See the map"
      />
    ),
    ready && <GotIt key="got" refCode={r.ref} />,
    <Item
      key="chat"
      href={`${here}/messages`}
      icon="mail"
      title="Message us"
      sub={`We aim to reply ${replyWithin(settings.responseTargetMinutes)}`}
    />,
    papers > 0 && (
      <Item
        key="papers"
        href={`${here}/papers`}
        icon="receipt"
        title="Receipts and quote"
        sub={`${papers} paper${papers > 1 ? "s" : ""}`}
      />
    ),
    done && (
      <Item
        key="again"
        href={`/request-quote?reorder=${encodeURIComponent(r.ref)}`}
        icon="refresh"
        title="Order this again"
        sub="We fill in the request for you"
      />
    ),
  ];
  return (
    <Screen world={r.division}>
      <PageHead
        title={ready ? "Ready to collect" : job.title}
        sub={ready ? job.title : done ? job.sub : job.due ? `Due ${job.due}` : `Sent ${dayMonth(r.createdMs)}`}
        back="/account/jobs"
      />
      {ready && (
        <section className={`${card} mb-3 py-6 text-center`}>
          <div
            className="mx-auto w-[168px] rounded-[24px] bg-white p-3 [&_svg]:h-auto [&_svg]:w-full"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: await qrSvg(verifyUrl("o", order.ref)) }}
          />
          <p className="mt-4 text-[34px] font-bold leading-none tracking-[0.08em] tabular-nums">
            {collectText(order.ref)}
          </p>
          <p className="mt-2 text-sm text-muted">Show this at the front desk</p>
        </section>
      )}
      {steps}
      {(step.stopped || step.held) && (
        <Hint icon="alert" className="mb-3 px-1">
          {step.held
            ? "This job is on hold. Message us if you have a question."
            : "This job was stopped. Message us if you still want it."}
        </Hint>
      )}
      <Items label="This job">{rows}</Items>
      {asked && (
        <div className="soft-fields mt-3">
          <FeedbackForm refCode={r.ref} k="" />
        </div>
      )}
    </Screen>
  );
}
