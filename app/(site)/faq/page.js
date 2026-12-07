import { getFaqs } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { Accordion } from "@/components/ui/nav";
import { Button } from "@/components/ui/core";
import { Block, SectionHeading } from "@/components/site/parts";

export const dynamic = "force-dynamic";
export const metadata = { title: "FAQ", description: "Frequently asked questions about working with Zulhaco Group." };
export default async function Faq() {
  const [rows, s] = await Promise.all([getFaqs(), getSettings()]);
  const faqs = rows.length ? rows.map((f) => ({ id: f.id, title: f.question, body: f.answer })) : [
    { id: "a", title: "How do I get a price?", body: "Send a quote request. We reply with a written quotation once we understand your specifications." },
    { id: "b", title: "How quickly will you respond?", body: `We aim to respond within ${s.responseTargetMinutes} minutes during working hours (${(s.hoursText || []).join("; ")}).` },
    { id: "c", title: "Do you deliver nationwide?", body: "Yes. Delivery is nationwide, or you can collect from Kaduna." },
    { id: "d", title: "Do I need an account?", body: "No. You can send a request without an account and track it with the link we email you. An account keeps all your past requests in one place." },
    { id: "e", title: "What happens to the files I upload?", body: "Files are stored privately and scanned before our team opens them. Only the people handling your request can see them." },
    { id: "f", title: "How and when do I pay?", body: "Payment terms, including any deposit, are stated in your written quote before you approve it." },
  ];
  return (
    <Block><div className="mx-auto max-w-3xl"><SectionHeading kicker="FAQ" title="Questions, answered." /><div className="reveal"><Accordion items={faqs} /></div>
      <div className="reveal mt-10 flex flex-col items-start justify-between gap-4 rounded-3xl bg-panel/60 p-6 sm:flex-row sm:items-center"><p className="text-lg">Still have a question?</p><Button href="/contact" variant="outline">Contact us</Button></div></div></Block>
  );
}
