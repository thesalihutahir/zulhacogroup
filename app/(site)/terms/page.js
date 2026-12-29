import { Block } from "@/components/site/parts";
import { groupMeta } from "@/lib/seo";

export const metadata = groupMeta("/terms", {
  title: "Terms of Service | Zulhaco Group",
  description: "The terms for using this website and ordering from Zulhaco Group.",
});
export default function Page() {
  return (
    <Block>
      <article className="max-w-2xl space-y-8 text-[16px] leading-relaxed">
        <header>
          <h1 className="mb-4 !text-[clamp(2.25rem,6vw,3.5rem)] !font-bold !leading-[1.03] !tracking-[-0.04em]">
            Terms of Service
          </h1>
          <p className="rounded-row bg-warning-bg p-3 text-sm text-warning-fg">
            Draft text. To be reviewed by legal counsel before launch.
          </p>
        </header>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Quotations</h2>
          <p className="text-muted">
            A quotation is an offer valid for the period stated on it. Prices and specifications are confirmed in
            writing.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Orders and payment</h2>
          <p className="text-muted">
            Work begins when a quote is accepted and any agreed deposit is received. Invoices state amounts, due dates
            and payment methods.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Your content</h2>
          <p className="text-muted">
            You are responsible for the accuracy of the details, artwork and content you provide and for having the
            right to use them.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Proofs and approvals</h2>
          <p className="text-muted">
            Where a proof, sample or size list is provided, production proceeds on your approval. Please check carefully
            before approving.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Delivery</h2>
          <p className="text-muted">
            Delivery is nationwide or by collection from Kaduna. Timelines and delivery arrangements are agreed for each
            order.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Complaints</h2>
          <p className="text-muted">
            Please raise any concern promptly through the Contact page so we can resolve it fairly.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Changes</h2>
          <p className="text-muted">We may update these terms. The version on this page applies.</p>
        </section>
      </article>
    </Block>
  );
}
