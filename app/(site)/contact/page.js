import ContactForm from "@/components/ContactForm";
import { getSettings } from "@/lib/settings";
import { Icon, Button } from "@/components/ui/core";
import { Block, SectionHeading } from "@/components/site/parts";
import { waLink } from "@/lib/format";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = { title: "Contact", description: "Contact Zulhaco Group in Kaduna, Nigeria." };
export default async function Contact() {
  const s = await getSettings();
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.address)}`;
  const rows = [
    [
      "phone",
      "Phone",
      (s.phones || []).map((p) => (
        <a key={p} href={`tel:${p}`} className="mr-4 inline-block no-underline hover:underline">
          {p}
        </a>
      )),
    ],
    [
      "mail",
      "Email",
      <a key="e" href={`mailto:${s.email}`} className="no-underline hover:underline">
        {s.email}
      </a>,
    ],
    [
      "clock",
      "Working hours",
      (s.hoursText || []).map((h) => (
        <span key={h} className="block">
          {h}
        </span>
      )),
    ],
    [
      "globe",
      "Address",
      <a key="a" href={maps} target="_blank" rel="noopener noreferrer" className="no-underline hover:underline">
        {s.address}
      </a>,
    ],
  ];
  return (
    <Block>
      <SectionHeading
        as="h1"
        kicker="Contact"
        title="Talk to us."
        lead="Need a price? A quote request gets you a faster, more precise reply."
      />
      <div className="grid gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
        <div className="reveal space-y-6">
          {rows.map(([icon, k, v]) => (
            <div key={k} className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-tint text-link">
                <Icon name={icon} size={22} />
              </span>
              <div>
                <p className="text-sm text-muted">{k}</p>
                <div className="text-lg">{v}</div>
              </div>
            </div>
          ))}
          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Button href={waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.")} variant="outline">
              Chat on WhatsApp
            </Button>
            <Button href="/request-quote" icon="arrow">
              Request a Quote
            </Button>
          </div>
        </div>
        <div className="reveal reveal-d1">
          <ContactForm />
        </div>
      </div>
    </Block>
  );
}
