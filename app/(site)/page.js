import Link from "next/link";
import site from "@/lib/site.json";
import { getPortfolio, getTestimonials } from "@/lib/content";
import Testimonials from "@/components/site/Testimonials";
import { getSettings } from "@/lib/settings";
import WorldImage from "@/components/ui/WorldImage";
import { Button, Icon } from "@/components/ui/core";
import { HERO_IMAGE } from "@/components/site/parts";
import { waLink } from "@/lib/format";
import { FORM_FIELDS } from "@/lib/forms";
import CallbackForm from "@/components/site/CallbackForm";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;

const PRINCIPLES = [
  ["quote", "Written quotations", "Clear scope and price in writing before any work starts."],
  ["shield", "Confirmed specifications", "Proofs, sizes and details are approved before production begins."],
  ["truck", "Honest delivery", "Realistic timelines, nationwide delivery or collection from Kaduna."],
];
const PRINT_PRODUCTS = FORM_FIELDS.prints[0].options.filter((o) => o !== "Other");
const SHORT = { prints: "Prints", multimedia: "Multimedia", apparel: "Apparel", aid: "Aid" };

export default async function Home() {
  const [work, s, kind] = await Promise.all([getPortfolio(), getSettings(), getTestimonials()]);
  const c = site.company;
  const ld = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: c.name,
    legalName: c.legal,
    email: s.email,
    foundingDate: "2024-09-26",
    address: {
      "@type": "PostalAddress",
      streetAddress: "A05, Clara Street, Rafin Guza",
      addressLocality: "Kaduna",
      addressRegion: "Kaduna State",
      addressCountry: "NG",
    },
  };
  const shots = work.filter((w) => w.images?.[0]).slice(0, 8);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }}
      />

      {/* Hero */}
      <section className="relative isolate flex min-h-[78svh] items-end overflow-hidden bg-deep text-white lg:min-h-[82svh]">
        <WorldImage name="group-hero" alt="" ratio="absolute inset-0 -z-20 h-full" priority mobile />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-deep via-deep/60 to-deep/10" aria-hidden="true" />
        <div className="wrap w-full pb-12 pt-24 sm:pb-16 lg:pb-24">
          <h1 className="hero-in hero-in-1 max-w-4xl !text-[clamp(2.7rem,9.5vw,5.75rem)] !leading-[0.98]">
            {c.tagline}
          </h1>
          <p className="hero-in hero-in-2 mt-5 max-w-xl text-lg text-white/85 sm:text-xl">
            Printing, multimedia, apparel and community support from Kaduna, under one ethical standard.
          </p>
          <div className="hero-in hero-in-3 mt-8 flex flex-col gap-3 sm:flex-row">
            <Button
              href="/request-quote"
              size="lg"
              icon="arrow"
              className="!border-white !bg-white !text-deep hover:!bg-white/90"
            >
              Request a Quote
            </Button>
            <Button
              href="#divisions"
              size="lg"
              variant="outline"
              className="!border-white/60 !text-white hover:!bg-white hover:!text-deep"
            >
              Our divisions
            </Button>
          </div>
          <p className="hero-in hero-in-4 mt-6 flex items-center gap-2 text-sm text-white/75">
            <Icon name="clock" size={16} />
            We aim to reply within {s.responseTargetMinutes} minutes in working hours.
          </p>
        </div>
      </section>

      {/* The four divisions as four colour bands: the group's own palette, one doorway each */}
      <nav id="divisions" aria-label="Divisions" className="scroll-mt-16">
        {site.divisions.map((d) => (
          <Link
            key={d.slug}
            href={`/divisions/${d.slug}`}
            data-world={d.slug}
            className="group block bg-band text-on-band no-underline"
          >
            <div className="wrap grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 py-7 sm:py-9 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto] lg:py-11">
              <h2 className="!text-[clamp(2.1rem,7vw,4.25rem)] !font-bold !leading-none !tracking-[-0.04em]">
                <span className="mr-2 text-[0.42em] font-semibold tracking-normal text-on-band/65 align-middle">
                  Zulhaco
                </span>
                {SHORT[d.slug]}
              </h2>
              <span className="row-span-2 grid h-12 w-12 place-items-center rounded-full bg-on-band/10 transition duration-300 group-hover:translate-x-1 group-hover:bg-on-band group-hover:text-band md:order-3 md:row-span-1 lg:h-14 lg:w-14">
                <Icon name="arrow" size={24} />
              </span>
              <p className="max-w-md text-[15px] text-on-band/80 md:order-2 md:text-base">{d.summary}</p>
            </div>
          </Link>
        ))}
      </nav>

      {/* Prints quick start: the division most visitors come for, one tap from a quote or a call back */}
      <section data-world="prints" className="section bg-tint">
        <div className="wrap grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <div className="reveal">
            <h2 className="mb-4">Need something printed?</h2>
            <p className="mb-6 max-w-md text-lg text-muted">
              Pick what you need to start a quote, or leave your number and we&rsquo;ll get back to you.
            </p>
            <div className="flex flex-wrap gap-2">
              {PRINT_PRODUCTS.map((p) => (
                <Link
                  key={p}
                  href={`/request-quote?division=prints&product=${encodeURIComponent(p)}`}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-card px-4 text-fg no-underline transition hover:border-primary"
                >
                  {p}
                  <Icon name="arrow" size={14} className="text-link" />
                </Link>
              ))}
            </div>
          </div>
          <div className="reveal reveal-d2">
            <CallbackForm division="prints" />
          </div>
        </div>
      </section>

      {/* The standard */}
      <section className="section">
        <div className="wrap grid gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-20">
          <div className="reveal">
            <h2 className="mb-4">Four divisions. One standard.</h2>
            <p className="max-w-md text-lg text-muted">
              Honesty, fairness and commitments kept: how we deal with customers, staff, suppliers and partners in every
              division.
            </p>
          </div>
          <ul className="divide-y divide-line border-y border-line">
            {PRINCIPLES.map(([icon, t, d], i) => (
              <li key={t} className={`reveal reveal-d${i + 1} flex gap-4 py-5 sm:gap-5 sm:py-6`}>
                <Icon name={icon} size={26} className="mt-0.5 text-link" />
                <div>
                  <h3 className="mb-1">{t}</h3>
                  <p className="text-muted">{d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Process: the order matters, so the steps are numbered */}
      <section className="band">
        <div className="wrap section">
          <h2 className="reveal mb-10 max-w-2xl sm:mb-14">From request to delivery.</h2>
          <ol className="grid gap-x-8 gap-y-7 md:grid-cols-4">
            {site.steps.map((st, i) => (
              <li key={st.t} className={`reveal reveal-d${i + 1} grid grid-cols-[auto_1fr] gap-x-4 md:block`}>
                <span className="mb-3 inline-grid h-9 w-9 place-items-center rounded-full bg-on-band font-semibold text-band">
                  {i + 1}
                </span>
                <div>
                  <h3 className="mb-1">{st.t}</h3>
                  <p className="text-on-band/75">{st.d}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="reveal mt-12">
            <Button
              href="/request-quote"
              variant="outline"
              className="!border-on-band/50 !text-on-band hover:!bg-on-band hover:!text-band"
              icon="arrow"
            >
              Start a request
            </Button>
          </div>
        </div>
      </section>

      {/* Real work only: a scrolling strip of images, no boxes */}
      {shots.length > 0 && (
        <section className="section">
          <div className="wrap mb-6 flex items-end justify-between gap-4">
            <h2 className="reveal">Recent work.</h2>
            <Link
              href="/portfolio"
              className="flex items-center gap-1.5 font-medium text-link no-underline hover:underline"
            >
              Portfolio
              <Icon name="arrow" size={16} />
            </Link>
          </div>
          <ul className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 sm:px-8 lg:px-[max(2rem,calc((100vw-1180px)/2+2rem))]">
            {shots.map((w) => (
              <li key={w.id} className="w-[72vw] max-w-[380px] shrink-0 snap-start">
                <img
                  src={w.images[0]}
                  alt={w.title}
                  loading="lazy"
                  className="aspect-[4/5] w-full rounded-2xl object-cover"
                />
                <p className="mt-2 text-sm font-medium">{w.title}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Testimonials items={kind} />

      {/* Aid */}
      <section data-world="aid" className="bg-tint">
        <div className="grid items-stretch md:grid-cols-2">
          <WorldImage
            name="aid-donate"
            alt=""
            ratio="aspect-[4/3] md:aspect-auto md:h-full"
            sizes="(min-width: 768px) 50vw, 100vw"
          />
          <div className="wrap section !max-w-xl md:!mx-0 md:px-12 lg:px-16">
            <h2 className="mb-4">{site.divisions[3].summary}</h2>
            <p className="mb-7 text-muted">
              Educational support, community development and humanitarian assistance, run as a division of {c.legal}.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button href="/divisions/aid" icon="arrow">
                Zulhaco Aid
              </Button>
              {s.donationsEnabled && (
                <Button href="/donate" variant="outline">
                  Donate
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Credentials */}
      <section className="border-b border-line">
        <div className="wrap flex flex-wrap gap-x-6 gap-y-2 py-6 text-sm text-muted">
          <span className="font-medium text-fg">{c.legal}</span>
          <span>{c.rc}</span>
          <span>Incorporated {c.incorporated}</span>
          <span>SMEDAN-registered</span>
          <span>Kaduna, Nigeria</span>
        </div>
      </section>

      {/* Final call */}
      <section className="section">
        <div className="wrap reveal max-w-3xl">
          <h2 className="mb-4 !text-[clamp(2.2rem,6vw,3.6rem)]">Tell us what you need.</h2>
          <p className="mb-8 max-w-xl text-lg text-muted">
            Create your free account, send a request and receive a written quotation.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button href="/request-quote" size="lg" icon="arrow">
              Request a Quote
            </Button>
            <Button
              href={waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.")}
              size="lg"
              variant="outline"
            >
              Chat on WhatsApp
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
