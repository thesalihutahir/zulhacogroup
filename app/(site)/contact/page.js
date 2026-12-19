import ContactForm from "@/components/ContactForm";
import { getSettings } from "@/lib/settings";
import { Button } from "@/components/ui/core";
import { PageHeader, QuickActions, IconCircle } from "@/components/ui/app";
import Link from "next/link";
import { waLink } from "@/lib/format";
import site from "@/lib/site.json";
import { LEGAL_LINKS } from "@/lib/app-nav";
import { qrSvg } from "@/lib/qr";
import { siteUrl } from "@/lib/api";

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
  const wa = waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.");
  // A contact card the phone camera offers to save. Kept short so the code stays easy to scan.
  const esc = (v = "") => String(v).replace(/([,;\\])/g, "\\$1");
  const vcard = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "FN:Zulhaco Group",
    `ORG:${esc(site.company.legal)}`,
    ...(s.phones || []).slice(0, 2).map((p) => `TEL;TYPE=WORK:${p}`),
    s.email && `EMAIL:${s.email}`,
    s.address && `ADR;TYPE=WORK:;;${esc(s.address)};;;;Nigeria`,
    `URL:${siteUrl()}`,
    "END:VCARD",
  ]
    .filter(Boolean)
    .join("\n");
  const codes = [
    wa && ["Chat on WhatsApp", "Scan to open a chat with us.", await qrSvg(wa)],
    ["Save our contact", "Scan to add us to your phone's contacts.", await qrSvg(vcard)],
  ].filter(Boolean);
  return (
    <div className="wrap pb-10 pt-4">
      <PageHeader title="Contact us" sub="Need a price? A quote request gets you a faster, more precise reply." />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr] lg:gap-6">
        <div className="space-y-4">
          <QuickActions
            items={[
              s.phones?.[0] && { icon: "phone", label: "Call", href: `tel:${s.phones[0]}` },
              wa && { icon: "whatsapp", label: "WhatsApp", href: wa, external: true },
              s.email && { icon: "mail", label: "Email", href: `mailto:${s.email}` },
              { icon: "map", label: "Directions", href: maps, external: true },
            ].filter(Boolean)}
          />
          <ul className="divide-y divide-line rounded-card bg-card px-5 shadow-sm">
            {rows.map(([icon, k, v]) => (
              <li key={k} className="flex items-start gap-3 py-4">
                <IconCircle icon={icon} size={40} />
                <div className="min-w-0">
                  <p className="text-sm text-muted">{k}</p>
                  <div>{v}</div>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden gap-4 lg:grid lg:grid-cols-2">
            {codes.map(([t, n, svg]) => (
              <div key={t} className="rounded-card bg-card p-4 text-sm shadow-sm">
                <div className="mx-auto w-28 rounded-lg bg-white p-1.5" dangerouslySetInnerHTML={{ __html: svg }} />
                <p className="mt-3 font-semibold">{t}</p>
                <p className="text-muted">{n}</p>
              </div>
            ))}
          </div>
          <Button href="/request-quote" className="w-full">
            Request a quote
          </Button>
          <section aria-label="Company" className="rounded-card bg-card p-5 text-sm shadow-sm">
            <p className="font-semibold">{site.company.tagline}</p>
            <p className="mt-1 text-muted">
              {site.company.legal} · {site.company.rc}
            </p>
            <nav aria-label="Company and legal" className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
              {[["/about", "About"], ["/careers", "Careers"], ...LEGAL_LINKS].map(([h, l]) => (
                <Link key={h} href={h} className="text-muted no-underline hover:text-fg">
                  {l}
                </Link>
              ))}
            </nav>
          </section>
        </div>
        <ContactForm />
      </div>
    </div>
  );
}
