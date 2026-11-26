import QuoteWizard from "@/components/QuoteWizard";
import { getServices, divisions } from "@/lib/content";
import { Section, Kicker } from "@/components/ui";

export const metadata = { title: "Request a Quote", description: "Tell us what you need and receive a written quotation from Zulhaco Group." };
export default async function RequestQuote({ searchParams }) {
  const q = await searchParams;
  const services = (await getServices()).map((s) => ({ slug: s.slug, title: s.title, division: s.division }));
  const initial = { division: divisions.some((d) => d.slug === q?.division) ? q.division : "", service: q?.service || "" };
  return (
    <Section><Kicker>Request a Quote</Kicker><h1 className="mb-3">Tell us what you need.</h1>
      <p className="mb-8 max-w-xl text-slate">No account needed. You will get a reference number and a link to track your request.</p>
      <QuoteWizard divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))} services={services} initial={initial} />
    </Section>
  );
}
