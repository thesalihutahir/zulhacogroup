import Link from "next/link";
import Legal, { Part, Points, legalLink } from "@/components/site/Legal";
import { getSettings } from "@/lib/settings";
import { groupMeta } from "@/lib/seo";
import site from "@/lib/site.json";

// Contact details come from Settings; cached for a minute, and staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = groupMeta("/terms", {
  title: "Terms of Service | Zulhaco Group",
  description: "The terms for ordering from Zulhaco Group: quotes, payment, proofs, delivery, cancelling and refunds.",
});

/** Cancelling and refunds follow the Federal Competition and Consumer Protection Act 2018, sections 120 to 122 and 129
 *  to 131: those rights cannot be signed away, so nothing here may say "no refunds". */
export default async function Terms() {
  const s = await getSettings(),
    c = site.company;
  return (
    <Legal
      title="Terms of Service"
      lead="These are the terms for using this website and ordering from us. We have kept them short and plain, so please read them before you order."
    >
      <Part id="us" title="Who you are dealing with">
        <p>
          {c.legal} ({c.rc}), trading as {c.name}, of {s.address}. These terms cover all our divisions. If your written
          quote says something different, the quote applies to that job.
        </p>
      </Part>
      <Part id="account" title="Your account">
        <p>
          You can send a request online without an account. To accept a quote, pay online and follow a job you sign in,
          and you must be 18 or over. Please give us correct details, keep your password private, and tell us quickly if
          you think someone else has used your account.
        </p>
      </Part>
      <Part id="quotes" title="Quotes and orders">
        <p>
          We send a written quote with the work, the quantity and the price. It is open until the date shown on it. A
          price shown on the website before we send a quote is a guide until we confirm it.
        </p>
        <p>
          Your order is made when you accept the quote, in your account or by telling our staff. If you want to change
          something afterwards, ask us. We will tell you about any new price or date before we go on.
        </p>
      </Part>
      <Part id="payment" title="Payment">
        <Points
          items={[
            "Your quote or invoice says how much to pay first and when the rest is due. Work starts after the first payment, unless we agree otherwise.",
            "You can pay online through Paystack, by bank transfer, or at our office. You see the full amount, with any payment fee, before you confirm an online payment.",
            "Pay only into the accounts shown on our invoices or on this website, and never into a staff member’s personal account. Ask us if you are not sure.",
            "We give you a receipt for every payment.",
          ]}
        />
      </Part>
      <Part id="content" title="Your designs and files">
        <p>
          What you send us stays yours. You confirm that you have the right to use it, including any logo, picture or
          name in it, and you allow us and our production partners to use it for your job.
        </p>
        <p>
          Once your job is fully paid, the final design we made for you is yours to use. Our working files and the ideas
          you did not choose stay ours, unless your quote says otherwise.
        </p>
        <p>
          We may turn down work that is unlawful, harmful, deceptive or against our values. If we have already taken
          money for work we then turn down, we return it. We ask you before we show your job as an example of our work.
        </p>
      </Part>
      <Part id="proofs" title="Proofs">
        <p>
          Where we send you a proof, sample or size list, we produce the job after you approve it. Please check
          spellings, numbers, sizes and colours with care, because we make what you approved. Colours on a screen can
          look slightly different on paper or cloth.
        </p>
      </Part>
      <Part id="delivery" title="Delivery and collection">
        <p>
          We deliver across Nigeria, or you can collect in Kaduna. Dates depend on when you pay, send your files and
          approve your proof. If we are going to be late, we will tell you as soon as we know. If we cannot do the work
          within a reasonable time, you can cancel and get back what you paid for the work not done.
        </p>
        <p>
          We ask for your collection code before we hand over a job, so share it only with the person collecting for
          you.
        </p>
      </Part>
      <Part id="cancel" title="Cancelling">
        <p>
          You can cancel an order at any time before it is finished by telling us in writing or in your account chat.
        </p>
        <Points
          items={[
            ["Before we start work:", "we return everything you paid."],
            [
              "After we start:",
              "we return what you paid, less a fair charge for the design work, materials and production already done. We show you how we worked it out.",
            ],
            ["If the person the order is for has died or is in hospital:", "there is no cancellation charge."],
          ]}
        />
      </Part>
      <Part id="refunds" title="Returns and refunds">
        <p>
          Please check your job when you receive it and tell us about a problem as soon as you can, within 7 days if
          possible, with pictures if they help. Telling us later does not end your rights under the law.
        </p>
        <Points
          items={[
            [
              "If it is faulty, or not what we agreed:",
              "you can return it for a full refund or, if you prefer, we correct or remake it at no cost to you.",
            ],
            [
              "If you told us what it was for and it is not suitable for that:",
              "you can also return it for a full refund within a reasonable time.",
            ],
            [
              "If you change your mind after it is made:",
              "we usually cannot take it back, because it was made only for you.",
            ],
            [
              "If the mistake was in the proof you approved:",
              "it is not a fault in our work, but talk to us and we will help where we can.",
            ],
          ]}
        />
        <p>
          Once we agree a refund, we send it within 7 working days, to the card or account you paid with where we can.
          Your bank may take some more days to show it.
        </p>
      </Part>
      <Part id="responsibility" title="Our responsibility">
        <p>
          We are responsible for doing the work with care and as agreed. We are not responsible for delays caused by
          things outside our control, such as power failure across the city, bad weather or unrest, but we will tell you
          and agree a new date with you. We try to keep this website working and correct, but we cannot promise it will
          never have a fault.
        </p>
        <p>
          Nothing in these terms takes away your rights under the Federal Competition and Consumer Protection Act 2018
          or any other law.
        </p>
      </Part>
      <Part id="complaints" title="Complaints and disputes">
        <p>
          Tell us first, by email at{" "}
          <a className={legalLink} href={`mailto:${s.email}`}>
            {s.email}
          </a>{" "}
          or through the{" "}
          <Link className={legalLink} href="/contact">
            Contact page
          </Link>
          . We will reply within 7 working days and try to settle it fairly. You can also take a complaint to the{" "}
          <a className={legalLink} href="https://fccpc.gov.ng" rel="noopener">
            Federal Competition and Consumer Protection Commission
          </a>
          . These terms follow the laws of the Federal Republic of Nigeria, and Nigerian courts can decide any dispute.
        </p>
      </Part>
      <Part id="privacy" title="Your information">
        <p>
          The{" "}
          <Link className={legalLink} href="/privacy">
            Privacy Policy
          </Link>{" "}
          explains how we use your personal data.
        </p>
      </Part>
      <Part id="changes" title="Changes to these terms">
        <p>
          When we change these terms, we update the date at the top. The terms on the day you accepted your quote apply
          to that order.
        </p>
      </Part>
    </Legal>
  );
}
