import { getFaqs } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { Section, Kicker } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "FAQ", description: "Frequently asked questions about working with Zulhaco Group." };
export default async function Faq() {
  const [rows, s] = await Promise.all([getFaqs(), getSettings()]);
  const faqs = rows.length ? rows : [
    { id: "a", question: "How do I get a price?", answer: "Send a quote request. We reply with a written quotation once we understand your specifications." },
    { id: "b", question: "How quickly will you respond?", answer: `We aim to respond within ${s.responseTargetMinutes} minutes during working hours.` },
    { id: "c", question: "Do you deliver nationwide?", answer: "Yes. Delivery is nationwide, or you can collect from Kaduna." },
    { id: "d", question: "Do I need an account?", answer: "No. You can send a request without an account and track it with the link we email you. An account lets you see all your past requests in one place." },
  ];
  return (
    <Section><Kicker>FAQ</Kicker><h1 className="mb-8">Questions, answered.</h1>
      <div className="max-w-2xl space-y-3">{faqs.map((f) => <details key={f.id} className="card"><summary className="cursor-pointer">{f.question}</summary><p className="mt-3 text-slate">{f.answer}</p></details>)}</div></Section>
  );
}
