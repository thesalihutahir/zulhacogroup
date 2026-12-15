import Link from "next/link";
import site from "@/lib/site.json";
import { getPortfolio, getTestimonials } from "@/lib/content";
import Testimonials from "@/components/site/Testimonials";
import { getSettings } from "@/lib/settings";
import WorldImage from "@/components/ui/WorldImage";
import { Button, Icon } from "@/components/ui/core";
import { Block, SectionHeading, DivisionCard } from "@/components/site/parts";
import { waLink } from "@/components/ui";

export const dynamic = "force-dynamic";

const PRINCIPLES = [
  ["quote", "Written quotations", "Clear scope and price in writing before any work starts."],
  ["shield", "Confirmed specifications", "Proofs, sizes and details are approved before production begins."],
  ["truck", "Honest delivery", "Realistic timelines, nationwide delivery or collection from Kaduna."],
];

export default async function Home() {
  const [work, s, kind] = await Promise.all([getPortfolio(), getSettings(), getTestimonials()]);
  const c = site.company;
  const ld = { "@context": "https://schema.org", "@type": "Organization", name: c.name, legalName: c.legal, email: s.email, foundingDate: "2024-09-26", address: { "@type": "PostalAddress", streetAddress: "A05, Clara Street, Rafin Guza", addressLocality: "Kaduna", addressRegion: "Kaduna State", addressCountry: "NG" } };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      {/* Hero */}
      <section className="relative isolate flex min-h-[88svh] items-end overflow-hidden bg-deep text-white sm:min-h-[72svh] lg:min-h-[86svh]">
        <WorldImage name="group-hero" alt="" ratio="absolute inset-0 -z-20 h-full" priority mobile />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-deep via-deep/55 to-deep/20" aria-hidden="true" />
        <div className="wrap w-full pb-14 pt-28 sm:pb-20 lg:pb-32">
          <p className="hero-in hero-in-1 mb-4 text-[13px] uppercase tracking-[0.22em] text-white/80">Zulhaco Group · Kaduna, Nigeria</p>
          <h1 className="hero-in hero-in-2 max-w-4xl !text-[clamp(2.6rem,9vw,5.5rem)] !leading-[1.04]">{c.tagline}</h1>
          <p className="hero-in hero-in-3 mt-5 max-w-xl text-lg text-white/85">Printing, multimedia, apparel and community support under one ethical standard.</p>
          <div className="hero-in hero-in-4 mt-8 flex flex-col gap-3 sm:flex-row">
            <Button href="/request-quote" size="lg" icon="arrow" className="!bg-white !text-deep !border-white hover:!opacity-90">Request a Quote</Button>
            <Button href="/divisions" size="lg" variant="outline" className="!border-white/70 !text-white hover:!bg-white hover:!text-deep">Explore divisions</Button>
          </div>
          <p className="hero-in hero-in-4 mt-6 flex items-center gap-2 text-sm text-white/75"><Icon name="clock" size={16} />We aim to respond within {s.responseTargetMinutes} minutes during working hours.</p>
        </div>
      </section>

      {/* Divisions */}
      <section className="relative z-10 pb-4 pt-10 sm:pt-12 lg:-mt-20 lg:pt-0">
        <div className="wrap">
          <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-6 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {site.divisions.map((d, i) => <DivisionCard key={d.slug} d={d} index={i} className="min-w-[78%] snap-center sm:min-w-0" />)}
          </div>
        </div>
      </section>

      {/* Standard */}
      <Block>
        <SectionHeading kicker="One group" title="Four divisions. One standard." lead="Honesty, fairness and commitments kept: the way we deal with customers, staff, suppliers and partners, in every division." />
        <div className="grid gap-8 md:grid-cols-3">
          {PRINCIPLES.map(([icon, t, d], i) => (
            <div key={t} className={`reveal reveal-d${i + 1}`}><span className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-tint text-link"><Icon name={icon} size={26} /></span><h3 className="mb-2">{t}</h3><p className="text-muted">{d}</p></div>))}
        </div>
      </Block>

      {/* Process */}
      <section className="band"><div className="wrap section">
        <div className="reveal mb-10 max-w-2xl sm:mb-14"><p className="kicker !text-on-band/70">How it works</p><h2>From request to delivery.</h2></div>
        <ol className="grid gap-8 md:grid-cols-4">
          {site.steps.map((st, i) => (
            <li key={st.t} className={`reveal reveal-d${i + 1} relative`}>
              <div className="mb-4 hidden h-px bg-on-band/25 md:block"><div className="line-draw h-px bg-on-band" /></div>
              <span className="mb-3 inline-grid h-9 w-9 place-items-center rounded-full bg-on-band text-band">{i + 1}</span><h3 className="mb-1.5">{st.t}</h3><p className="text-on-band/75">{st.d}</p>
            </li>))}
        </ol>
        <div className="reveal mt-12"><Button href="/request-quote" variant="outline" className="!border-on-band/50 !text-on-band hover:!bg-on-band hover:!text-band" icon="arrow">Start a request</Button></div>
      </div></section>

      {/* Selected work (only when real items exist) */}
      {work.length > 0 && (
        <Block>
          <SectionHeading kicker="Selected work" title="Recent projects." />
          <div className="grid gap-4 md:grid-cols-3">{work.slice(0, 6).map((w) => (
            <div key={w.id} data-world={w.division} className="reveal overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-line">{w.images?.[0] && <img src={w.images[0]} alt={w.title} className="aspect-[4/3] w-full object-cover" loading="lazy" />}<div className="p-5"><h3 className="text-lg">{w.title}</h3></div></div>))}</div>
          <div className="reveal mt-8"><Button href="/portfolio" variant="outline">View portfolio</Button></div>
        </Block>)}

      <Testimonials items={kind} />

      {/* Aid */}
      <Block world="aid">
        <div className="reveal grid items-center gap-8 overflow-hidden rounded-3xl bg-tint p-6 sm:p-10 md:grid-cols-2">
          <div><p className="kicker">Zulhaco Aid</p><h2 className="mb-4">{site.divisions[3].summary}</h2><p className="mb-6 text-muted">Educational support, community development and humanitarian assistance, run as a division of {c.legal}.</p>
            <div className="flex flex-col gap-3 sm:flex-row"><Button href="/divisions/aid">Learn more</Button>{s.donationsEnabled && <Button href="/donate" variant="outline">Donate</Button>}</div></div>
          <WorldImage name="aid-donate" alt="" ratio="aspect-[4/3]" className="rounded-2xl" />
        </div>
      </Block>

      {/* Credentials */}
      <section className="border-y border-line"><div className="wrap flex flex-col gap-2 py-6 text-sm text-muted sm:flex-row sm:flex-wrap sm:justify-between"><span>{c.legal}</span><span>{c.rc}</span><span>Incorporated {c.incorporated}</span><span>SMEDAN-registered</span><span>{c.address.split(",").slice(0, 3).join(",")}</span></div></section>

      {/* Final call */}
      <Block>
        <div className="reveal mx-auto max-w-3xl text-center"><h2 className="mb-4 !text-[clamp(2rem,5vw,3.2rem)]">Tell us what you need.</h2><p className="mb-8 text-lg text-muted">Send a request and receive a written quotation. No account needed.</p>
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row"><Button href="/request-quote" size="lg" icon="arrow">Request a Quote</Button><Button href={waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.")} size="lg" variant="outline">Chat on WhatsApp</Button></div></div>
      </Block>
    </>
  );
}
