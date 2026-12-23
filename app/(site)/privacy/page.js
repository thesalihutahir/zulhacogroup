import { Block } from "@/components/site/parts";

export const metadata = { title: "Privacy Policy" };
export default function Page() {
  return (
    <Block>
      <article className="mx-auto max-w-2xl space-y-6 rounded-card bg-card p-5 shadow-sm sm:p-8">
        <header>
          <h1 className="mb-3 !text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
            Privacy Policy
          </h1>
          <p className="rounded-row bg-warning-bg p-3 text-sm text-warning-fg">
            Draft text. To be reviewed by legal counsel before launch.
          </p>
        </header>
        <section>
          <h2 className="mb-1.5 !text-lg !font-semibold">What we collect</h2>
          <p className="text-muted">
            The details you give us: your name, phone number, email, organisation, the content of your request and any
            files you upload. If you create an account, we also keep your email address and your request history.
          </p>
        </section>
        <section>
          <h2 className="mb-1.5 !text-lg !font-semibold">Why we collect it</h2>
          <p className="text-muted">
            To respond to your requests, prepare quotations and invoices, deliver work, keep records, and improve our
            service.
          </p>
        </section>
        <section>
          <h2 className="mb-1.5 !text-lg !font-semibold">Where it is stored</h2>
          <p className="text-muted">
            Your data is stored with trusted providers: Google Firebase (database and file storage), Cloudflare
            (hosting), our email provider (messages) and Paystack (payments). Uploaded files are private and scanned
            before our team opens them.
          </p>
        </section>
        <section>
          <h2 className="mb-1.5 !text-lg !font-semibold">Who can see it</h2>
          <p className="text-muted">
            Only the staff who need it to handle your request. We do not sell your personal data.
          </p>
        </section>
        <section>
          <h2 className="mb-1.5 !text-lg !font-semibold">How long we keep it</h2>
          <p className="text-muted">
            We keep records for as long as needed for the purposes above and for our legal and accounting obligations.
            [Retention periods to be confirmed.]
          </p>
        </section>
        <section>
          <h2 className="mb-1.5 !text-lg !font-semibold">Your choices</h2>
          <p className="text-muted">
            You can ask us to show, correct or delete your personal data, or to stop contacting you. Contact us using
            the details on the Contact page. We handle personal data in line with applicable Nigerian data-protection
            law.
          </p>
        </section>
        <section>
          <h2 className="mb-1.5 !text-lg !font-semibold">Call-back requests</h2>
          <p className="text-muted">
            If you ask us to call you back, we keep your name, phone number and message only until we have contacted
            you. If you go ahead, they become part of your request; otherwise we delete them, and we delete any we have
            not handled after 30 days.
          </p>
        </section>
        <section>
          <h2 className="mb-1.5 !text-lg !font-semibold">Job applications</h2>
          <p className="text-muted">
            If you apply for a job, we keep your application, CV and notes from the hiring process so we can assess you
            and contact you. Only the people involved in hiring can see them. [Retention period to be confirmed.]
          </p>
        </section>
        <section>
          <h2 className="mb-1.5 !text-lg !font-semibold">Cookies</h2>
          <p className="text-muted">
            We use only essential cookies, for example to keep you signed in. See the Cookie Notice.
          </p>
        </section>
      </article>
    </Block>
  );
}
