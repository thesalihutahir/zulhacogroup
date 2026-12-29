import { Block } from "@/components/site/parts";
import { groupMeta } from "@/lib/seo";

export const metadata = groupMeta("/privacy", {
  title: "Privacy Policy | Zulhaco Group",
  description: "What personal information Zulhaco Group collects, why, and the choices you have.",
});
export default function Page() {
  return (
    <Block>
      <article className="max-w-2xl space-y-8 text-[16px] leading-relaxed">
        <header>
          <h1 className="mb-4 !text-[clamp(2.25rem,6vw,3.5rem)] !font-bold !leading-[1.03] !tracking-[-0.04em]">
            Privacy Policy
          </h1>
          <p className="rounded-row bg-warning-bg p-3 text-sm text-warning-fg">
            Draft text. To be reviewed by legal counsel before launch.
          </p>
        </header>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">What we collect</h2>
          <p className="text-muted">
            The details you give us: your name, phone number, email, organisation, the content of your request and any
            files you upload. If you create an account, we also keep your email address and your request history.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Why we collect it</h2>
          <p className="text-muted">
            To respond to your requests, prepare quotations and invoices, deliver work, keep records, and improve our
            service.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Where it is stored</h2>
          <p className="text-muted">
            Your data is stored with trusted providers: Google Firebase (database and file storage), Cloudflare
            (hosting), our email provider (messages) and Paystack (payments). Uploaded files are private and scanned
            before our team opens them.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Who can see it</h2>
          <p className="text-muted">
            Only the staff who need it to handle your request. We do not sell your personal data.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">How long we keep it</h2>
          <p className="text-muted">
            We keep records for as long as needed for the purposes above and for our legal and accounting obligations.
            [Retention periods to be confirmed.]
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Your choices</h2>
          <p className="text-muted">
            You can ask us to show, correct or delete your personal data, or to stop contacting you. Contact us using
            the details on the Contact page. We handle personal data in line with applicable Nigerian data-protection
            law.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Call-back requests</h2>
          <p className="text-muted">
            If you ask us to call you back, we keep your name, phone number and message only until we have contacted
            you. If you go ahead, they become part of your request; otherwise we delete them, and we delete any we have
            not handled after 30 days.
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Job applications</h2>
          <p className="text-muted">
            If you apply for a job, we keep your application, CV and notes from the hiring process so we can assess you
            and contact you. Only the people involved in hiring can see them. [Retention period to be confirmed.]
          </p>
        </section>
        <section>
          <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">Cookies</h2>
          <p className="text-muted">
            We use only essential cookies, for example to keep you signed in. See the Cookie Notice.
          </p>
        </section>
      </article>
    </Block>
  );
}
