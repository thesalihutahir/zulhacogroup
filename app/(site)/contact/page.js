import ContactForm from "@/components/ContactForm";
import { getSettings } from "@/lib/settings";
import { Section, Kicker, waLink } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contact", description: "Contact Zulhaco Group in Kaduna, Nigeria." };
export default async function Contact() {
  const s = await getSettings();
  return (
    <Section><Kicker>Contact</Kicker><h1 className="mb-8">Talk to us.</h1>
      <div className="grid gap-8 md:grid-cols-2">
        <div className="space-y-5">
          <div><p className="kicker !mb-1">Address</p><p>{s.address}</p></div>
          <div><p className="kicker !mb-1">Phone and WhatsApp</p><p>{(s.phones || []).map((p) => <span key={p}><a href={`tel:${p}`}>{p}</a> · </span>)}<a className="underline" href={waLink(s.whatsapp)} target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a></p></div>
          <div><p className="kicker !mb-1">Email</p><p><a href={`mailto:${s.email}`}>{s.email}</a></p></div>
          <div><p className="kicker !mb-1">Working hours</p><p>{(s.hoursText || []).map((h) => <span key={h}>{h}<br /></span>)}</p></div>
          <p className="text-slate">Need a price? <a className="underline" href="/request-quote">Request a quote</a> instead for a faster, more precise reply.</p>
        </div>
        <ContactForm />
      </div></Section>
  );
}
