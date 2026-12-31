import { getFaqs } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { Accordion } from "@/components/ui/nav";
import { Button } from "@/components/ui/core";
import { Block, SectionHeading } from "@/components/site/parts";
import Facts from "@/components/site/Facts";
import { faqFacts, groupMeta } from "@/lib/seo";
import { replyWithin } from "@/lib/core/hours-view.js";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = groupMeta("/faq", {
  title: "Questions and Answers | Zulhaco Group",
  description:
    "Prices, deposits, delivery, files and accounts: answers to common questions about working with Zulhaco Group.",
});
export default async function Faq() {
  const [rows, s] = await Promise.all([getFaqs(), getSettings()]);
  const faqs = rows.length
    ? rows.map((f) => ({ id: f.id, title: f.question, body: f.answer }))
    : [
        {
          id: "a",
          title: "How do I get a price?",
          body: "Send a quote request. We reply with a written quotation once we understand your specifications.",
        },
        {
          id: "b",
          title: "How quickly will you respond?",
          body: `We aim to reply ${replyWithin(s.responseTargetMinutes)} (${(s.hoursText || []).join("; ")}).`,
        },
        {
          id: "c",
          title: "Do you deliver nationwide?",
          body: "Yes. Delivery is nationwide, or you can collect from Kaduna.",
        },
        {
          id: "d",
          title: "Do I need an account?",
          body: "Not to ask for a price. Tell us what you need and leave your name, phone number and email address; we send you a link that opens your account, with no password to make. You sign in to accept the price, pay and follow the job. You can also create an account first, with Google or with your email and a password.",
        },
        {
          id: "e",
          title: "What happens to the files I upload?",
          body: "Files are stored privately. Only the people handling your request can see them.",
        },
        {
          id: "f",
          title: "How and when do I pay?",
          body: "Payment terms, including any deposit, are stated in your written quote before you approve it.",
        },
      ];
  return (
    <Block>
      <Facts of={faqFacts(faqs)} />
      <div className="mx-auto max-w-3xl">
        <SectionHeading as="h1" kicker="FAQ" title="Questions, answered." />
        <div>
          <Accordion items={faqs} plain />
        </div>
        <div className="mt-12 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <p className="text-xl font-semibold">Still have a question?</p>
          <Button href="/contact" variant="outline">
            Contact us
          </Button>
        </div>
      </div>
    </Block>
  );
}
