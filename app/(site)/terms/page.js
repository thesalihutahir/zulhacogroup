import { Block } from "@/components/site/parts";

export const metadata = { title: "Terms of Service" };
export default function Page() {
  return (
    <Block>
      <article className="mx-auto max-w-2xl space-y-8">
        <header>
          <h1 className="mb-4 !text-[clamp(2rem,5vw,3rem)]">Terms of Service</h1>
          <p className="rounded-xl bg-warning-bg p-3 text-sm text-warning-fg">
            Draft text. To be reviewed by legal counsel before launch.
          </p>
        </header>
        <section className="reveal">
          <h2 className="mb-2 !text-2xl">Quotations</h2>
          <p className="text-muted">
            A quotation is an offer valid for the period stated on it. Prices and specifications are confirmed in
            writing.
          </p>
        </section>
        <section className="reveal">
          <h2 className="mb-2 !text-2xl">Orders and payment</h2>
          <p className="text-muted">
            Work begins when a quote is accepted and any agreed deposit is received. Invoices state amounts, due dates
            and payment methods.
          </p>
        </section>
        <section className="reveal">
          <h2 className="mb-2 !text-2xl">Your content</h2>
          <p className="text-muted">
            You are responsible for the accuracy of the details, artwork and content you provide and for having the
            right to use them.
          </p>
        </section>
        <section className="reveal">
          <h2 className="mb-2 !text-2xl">Proofs and approvals</h2>
          <p className="text-muted">
            Where a proof, sample or size list is provided, production proceeds on your approval. Please check carefully
            before approving.
          </p>
        </section>
        <section className="reveal">
          <h2 className="mb-2 !text-2xl">Delivery</h2>
          <p className="text-muted">
            Delivery is nationwide or by collection from Kaduna. Timelines and delivery arrangements are agreed for each
            order.
          </p>
        </section>
        <section className="reveal">
          <h2 className="mb-2 !text-2xl">Complaints</h2>
          <p className="text-muted">
            Please raise any concern promptly through the Contact page so we can resolve it fairly.
          </p>
        </section>
        <section className="reveal">
          <h2 className="mb-2 !text-2xl">Changes</h2>
          <p className="text-muted">We may update these terms. The version on this page applies.</p>
        </section>
      </article>
    </Block>
  );
}
