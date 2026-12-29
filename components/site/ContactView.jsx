import ContactForm from "@/components/ContactForm";
import { getSettings } from "@/lib/settings";
import { Button, Icon } from "@/components/ui/core";
import { Band, Heading } from "@/components/site/web";
import { waLink } from "@/lib/format";
import site from "@/lib/site.json";
import { qrSvg } from "@/lib/qr";
import { siteUrl } from "@/lib/api";
import { requestLink } from "@/lib/core/quote-divisions.js";
import { askUrl, divisionUrl } from "@/lib/core/division-address.js";
import { replyWithin } from "@/lib/core/hours-view.js";

/** The contact page: the group's, or a division's on its own address. */
export default async function ContactView({ division = null }) {
  const s = await getSettings();
  const ask = requestLink(s, division?.slug);
  const name = division?.name || site.company.name;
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
  const wa = waLink(s.whatsapp, `Hello ${division?.name || "Zulhaco"}, I'd like to make an enquiry.`);
  // A contact card the phone camera offers to save. Kept short so the code stays easy to scan.
  const esc = (v = "") => String(v).replace(/([,;\\])/g, "\\$1");
  const vcard = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${name}`,
    `ORG:${esc(site.company.legal)}`,
    ...(s.phones || []).slice(0, 2).map((p) => `TEL;TYPE=WORK:${p}`),
    s.email && `EMAIL:${s.email}`,
    s.address && `ADR;TYPE=WORK:;;${esc(s.address)};;;;Nigeria`,
    `URL:${division ? new URL(divisionUrl(division.slug), siteUrl()).href : siteUrl()}`,
    "END:VCARD",
  ]
    .filter(Boolean)
    .join("\n");
  const codes = [
    wa && ["Chat on WhatsApp", "Scan to open a chat with us.", await qrSvg(wa)],
    ["Save our contact", "Scan to add us to your phone's contacts.", await qrSvg(vcard)],
  ].filter(Boolean);
  return (
    <>
      <Band className="!pt-10 sm:!pt-14" inner="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <div>
          <Heading
            as="h1"
            title={division ? `Contact ${division.name}` : "Contact us"}
            lead={
              ask.open
                ? "Need a price? A quote request gets you a faster, more precise reply."
                : "Send us a message or call, and we will help you directly."
            }
          />
          <div className="mt-6 flex flex-wrap gap-3">
            {wa && (
              <Button href={wa} target="_blank" rel="noopener noreferrer" icon="whatsapp">
                WhatsApp us
              </Button>
            )}
            {ask.open && (
              <Button href={division ? askUrl(division.slug, ask) : ask.href} variant="outline">
                Request a quote
              </Button>
            )}
          </div>
          <dl className="mt-10 divide-y divide-line border-y border-line">
            {rows.map(([icon, k, v]) => (
              <div key={k} className="flex items-start gap-4 py-5">
                <Icon name={icon} size={22} className="mt-0.5 shrink-0 text-primary" />
                <div className="min-w-0">
                  <dt className="text-sm text-muted">{k}</dt>
                  <dd className="mt-0.5 text-[16px] font-medium">{v}</dd>
                </div>
              </div>
            ))}
          </dl>
          <div className="mt-8 hidden gap-8 lg:flex">
            {codes.map(([t, n, svg]) => (
              <div key={t} className="flex items-center gap-4 text-sm">
                <div className="w-24 shrink-0 rounded-lg bg-white p-1.5" dangerouslySetInnerHTML={{ __html: svg }} />
                <div>
                  <p className="font-semibold">{t}</p>
                  <p className="text-muted">{n}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h2 className="!text-[19px] !font-bold">Send us a message</h2>
          <p className="mb-5 mt-1 text-muted">
            We reply by email or phone, usually {replyWithin(s.responseTargetMinutes)}.
          </p>
          <ContactForm department={division?.name || ""} />
        </div>
      </Band>
    </>
  );
}
