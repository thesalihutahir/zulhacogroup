import { Section, Kicker } from "@/components/ui";

export const metadata = { title: "Terms of Service" };
export default function Page() {
  return (<Section><Kicker>Legal</Kicker><h1 className="mb-4">Terms of Service</h1>
    <p className="mb-4 rounded-lg bg-cta/30 p-3 text-sm">Draft text. To be reviewed by legal counsel before launch.</p>
    <p className="max-w-2xl">Quotations are valid for the period stated on the quote. Work begins once a quote is accepted and any agreed deposit is received. Specifications, prices, timelines and payment terms are confirmed in writing before production. Customers are responsible for the accuracy and rights of the artwork and content they supply. Delivery and collection arrangements are agreed per order. Complaints should be raised promptly through the Contact page so we can resolve them fairly.</p></Section>);
}
