import Link from "next/link";
import Legal, { Part, Points, legalLink } from "@/components/site/Legal";
import { getSettings } from "@/lib/settings";
import { groupMeta } from "@/lib/seo";
import site from "@/lib/site.json";

// Contact details come from Settings; cached for a minute, and staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = groupMeta("/privacy", {
  title: "Privacy Policy | Zulhaco Group",
  description: "What personal information Zulhaco Group collects, why, and the choices you have.",
});

/** What must be here: Nigeria Data Protection Act 2023, section 27 (who we are, lawful basis, who receives it, rights,
 *  how long, complaints, automated decisions). Keep it true: change it when the system does. */
export default async function Privacy() {
  const s = await getSettings(),
    c = site.company;
  return (
    <Legal
      title="Privacy Policy"
      lead="This explains what we know about you, why we keep it, who sees it, and what you can ask us to do with it."
    >
      <Part id="who" title="Who we are">
        <p>
          {c.legal} ({c.rc}), trading as {c.name}, is responsible for the personal data described here. This covers all
          our divisions: Zulhaco Prints, Multimedia, Apparel and Aid.
        </p>
        <p>
          For anything about your data, write to{" "}
          <a className={legalLink} href={`mailto:${s.email}`}>
            {s.email}
          </a>{" "}
          with “Privacy” in the subject, or to {s.address}.
        </p>
      </Part>
      <Part id="collect" title="What we collect">
        <Points
          items={[
            ["Your details:", "name, phone number, email address, organisation, city and delivery address."],
            [
              "Your jobs:",
              "what you ask for, the files you send, our messages with you, quotes, proofs, orders, invoices and receipts.",
            ],
            [
              "Your payments:",
              "the amount, date, method and reference. If you pay by card, Paystack takes your card details; we never see or keep your full card number.",
            ],
            [
              "Your account:",
              "your email and how you sign in. If you continue with Google, we receive your name, email and picture from Google.",
            ],
            [
              "Your device:",
              "basic technical records, such as your internet address, used for security and to keep the website working, and the link or website that brought you to us.",
            ],
            ["Donations:", "if you give to Zulhaco Aid, your email, the amount and, if you choose, your name."],
          ]}
        />
        <p>
          We get most of this from you. Our staff may also record it when you visit, call or send us a WhatsApp message.
          You can choose not to give us your details, but we cannot price, make or deliver a job without the basics.
        </p>
      </Part>
      <Part id="why" title="Why we use it, and our legal reason">
        <Points
          items={[
            [
              "To do what you ask:",
              "to price, make and deliver your job, take payment and answer you. We need it for our agreement with you.",
            ],
            ["To keep proper records:", "for tax, accounting and company law. The law requires it."],
            [
              "To keep things safe and working:",
              "to prevent fraud, protect accounts, fix faults and improve our service. This is our legitimate interest.",
            ],
            [
              "To send you news and offers:",
              "only if you agree. You can stop at any time with the link in the email or in My Profile.",
            ],
          ]}
        />
        <p>
          The website may work out a price from our price list, but no decision with a legal or similarly serious effect
          on you is made by a computer alone.
        </p>
      </Part>
      <Part id="share" title="Who sees it">
        <p>Our staff see only what they need for their work. We do not sell your personal data. We share it with:</p>
        <Points
          items={[
            [
              "Production and delivery partners,",
              "who receive only what they need to make or deliver your job, such as your artwork or delivery address.",
            ],
            ["Paystack,", "which handles online payments and refunds under its own privacy policy."],
            ["Google,", "which provides sign-in, our database, file storage and phone notifications."],
            ["Cloudflare,", "which runs our website and carries our emails."],
            ["Our bank, accountants, auditors and lawyers,", "when their work for us needs it."],
            ["Government bodies and courts,", "when the law requires it."],
          ]}
        />
        <p>
          If you contact us on WhatsApp, WhatsApp also handles your messages under its own policy. A review you give us
          may appear on our website if we choose to show it. Ask us and we will take it down.
        </p>
      </Part>
      <Part id="abroad" title="Storage outside Nigeria">
        <p>
          Google and Cloudflare use computers in other countries, so your data may be stored or handled outside Nigeria.
          We need this to provide the service you asked for, and we use established providers that commit to protecting
          the data they hold for us.
        </p>
      </Part>
      <Part id="keep" title="How long we keep it">
        <Points
          items={[
            [
              "Invoices, payments and other accounting records:",
              "at least six years after the tax year they belong to, as Nigerian tax law requires.",
            ],
            ["Your account and its jobs:", "while your account is open. You can ask us to erase it at any time."],
            [
              "Requests without an account that never became an order:",
              "up to six months, unless we need them for a legal claim.",
            ],
            ["Call-back requests we have not handled:", "30 days."],
            [
              "Job applications:",
              "up to six months after the job is filled, unless you join us or ask us to keep them longer.",
            ],
          ]}
        />
      </Part>
      <Part id="safe" title="How we protect it">
        <p>
          The website uses an encrypted connection. Files you upload are private, and each member of staff can open only
          what their position allows. Important changes are recorded with the name of the person who made them.
        </p>
        <p>
          No system is perfectly safe. If a breach is likely to put you at high risk, we will tell you without delay,
          and we will report it to the Nigeria Data Protection Commission as the law requires.
        </p>
      </Part>
      <Part id="rights" title="Your rights">
        <p>You can ask us to:</p>
        <Points
          items={[
            "tell you what we hold about you and give you a copy",
            "correct anything wrong or incomplete",
            "erase what we are not required to keep",
            "limit how we use it, or stop using it for a purpose you object to",
            "move it to another company in a common file format",
          ]}
        />
        <p>
          Where we rely on your agreement, you can withdraw it at any time. That does not affect what we did before. If
          you have an account, you can download your data and ask us to erase it in My Profile. Otherwise, write to us.
          We answer within 30 days, free of charge, and may first check that it is really you.
        </p>
        <p>
          If you are not happy with our answer, you can complain to the{" "}
          <a className={legalLink} href="https://ndpc.gov.ng" rel="noopener">
            Nigeria Data Protection Commission
          </a>
          .
        </p>
      </Part>
      <Part id="children" title="Children">
        <p>
          Our online accounts are for people aged 18 and over. If a job involves a child’s details, such as names or
          sizes for school uniforms, please make sure the parent, guardian or school has agreed before you send them.
        </p>
      </Part>
      <Part id="cookies" title="Cookies">
        <p>
          We use a few cookies of our own and none for advertising. Each one is listed in the{" "}
          <Link className={legalLink} href="/cookies">
            Cookie Notice
          </Link>
          .
        </p>
      </Part>
      <Part id="changes" title="Changes to this policy">
        <p>
          When we change this policy, we update the date at the top. If a change matters to you, we will also tell you
          on the website or by email.
        </p>
      </Part>
    </Legal>
  );
}
