import Link from "next/link";
import site from "@/lib/site.json";
import { getPortfolio, getTestimonials } from "@/lib/content";
import Testimonials from "@/components/site/Testimonials";
import WorldImage from "@/components/ui/WorldImage";
import { getSettings } from "@/lib/settings";
import { Button, Icon } from "@/components/ui/core";
import { Band, Heading, MoreLink } from "@/components/site/web";
import { waLink } from "@/lib/format";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;

/** Home (approved 23 Dec 2026): a normal company home page. What Zulhaco does, who we are and how we work, with
 *  "Explore our services" leading to the divisions. */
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
  const wa = waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.");
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }}
      />

      <section data-world="group" className="relative isolate overflow-hidden bg-band text-on-band">
        <div className="absolute inset-0 -z-10">
          <WorldImage name="group-hero" mobile alt="" priority ratio="h-full" className="h-full" sizes="100vw" />
          <div className="absolute inset-0 bg-gradient-to-t from-band via-band/55 to-band/25" />
        </div>
        <div className="wrap flex min-h-[min(88svh,760px)] flex-col justify-end pb-28 pt-28 sm:pb-36">
          <h1 className="max-w-3xl !text-[clamp(2.375rem,6.5vw,4.25rem)] !font-bold !leading-[1.02] !tracking-[-0.045em]">
            Printing, media, apparel and community support, done honestly.
          </h1>
          <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-on-band/85">
            Four divisions under one standard: written quotes, approved proofs and realistic timelines.
          </p>
        </div>
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 h-14 w-full fill-page sm:h-24"
        >
          <path d="M0,120 L0,70 Q720,-30 1440,70 L1440,120 Z" />
        </svg>
      </section>

      <section aria-label="Our divisions" className="relative z-10 -mt-14 sm:-mt-20">
        <ul className="wrap grid max-w-3xl grid-cols-4 gap-2 sm:gap-4">
          {site.divisions.map((d) => (
            <li key={d.slug} data-world={d.slug}>
              <Link
                href={`/divisions/${d.slug}`}
                className="flex aspect-square flex-col items-center justify-center gap-2 rounded-[18px] bg-band px-1 text-on-band no-underline shadow-md transition-transform hover:-translate-y-0.5 sm:rounded-[22px]"
              >
                <span
                  aria-hidden="true"
                  className="inline-block aspect-[2616/2544] h-7 bg-current sm:h-10"
                  style={{
                    WebkitMask: `url(/brand/logo-${d.slug}.svg) center / contain no-repeat`,
                    mask: `url(/brand/logo-${d.slug}.svg) center / contain no-repeat`,
                  }}
                />
                <span className="text-[11px] font-bold uppercase tracking-[0.06em] sm:text-[13px]">
                  {d.name.replace("Zulhaco ", "")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="wrap mt-6 flex justify-center">
          <Button href="/services" size="lg" icon="grid">
            Explore our services
          </Button>
        </div>
      </section>

      <Band inner="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
        <WorldImage
          name="group-about"
          alt=""
          ratio="aspect-[16/11]"
          className="overflow-hidden rounded-[20px]"
          sizes="(min-width: 1024px) 45vw, 100vw"
        />
        <div>
          <Heading
            title="Who we are"
            lead={`Zulhaco began in late 2023 and was incorporated as ${c.legal} on ${c.incorporated}. We are a Kaduna company built on Islamic business principles: honest in what we represent, fair in our agreements and transparent in pricing.`}
          />
          <blockquote className="mt-6 max-w-2xl border-l-[3px] border-primary pl-4 text-[17px] font-medium leading-relaxed">
            Our vision: to become a leading conglomerate recognised for its ethical practices, quality services and
            positive societal impact.
          </blockquote>
          <MoreLink href="/about" className="mt-6">
            About Zulhaco
          </MoreLink>
        </div>
      </Band>

      <Band tone="dark" id="how">
        <h2 className="text-center !text-[clamp(1.875rem,4vw,2.5rem)] !font-bold !tracking-[-0.035em]">How it works</h2>
        <ol className="mt-10 grid sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-4">
          {site.steps.map((st, i) => (
            <li key={st.t} className="border-t border-on-band/15 py-5">
              <span className="text-[15px] font-bold tabular-nums text-on-band/60">0{i + 1}</span>
              <h3 className="mt-1.5 !text-[17px] !font-semibold !tracking-[-0.01em]">{st.t}</h3>
              <p className="mt-1 text-[15px] leading-relaxed text-on-band/70">{st.d}</p>
            </li>
          ))}
        </ol>
      </Band>

      {shots.length > 0 && (
        <Band id="work">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Heading title="Recent work" />
            <MoreLink href="/portfolio">See all our work</MoreLink>
          </div>
          <ul className="no-scrollbar -mx-5 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            {shots.map((w) => (
              <li key={w.id} className="w-[64vw] max-w-[300px] shrink-0 snap-start">
                <img
                  src={w.images[0]}
                  alt={w.title}
                  loading="lazy"
                  className="aspect-[4/5] w-full rounded-[18px] object-cover"
                />
                <p className="mt-2 text-sm font-medium">{w.title}</p>
              </li>
            ))}
          </ul>
        </Band>
      )}

      <Testimonials items={kind} />

      <section className="wrap pb-14 pt-12 sm:pb-20 sm:pt-16">
        <div className="flex flex-col items-start gap-4 rounded-[22px] bg-primary px-6 py-6 text-on-primary sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div>
            <p className="text-xl font-bold tracking-[-0.02em]">Have a job in mind?</p>
            <p className="mt-0.5 text-[15px] text-on-primary/80">
              Get a written quote. We aim to reply within {s.responseTargetMinutes} minutes in working hours.
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/request-quote"
              className="inline-flex min-h-[46px] items-center rounded-full bg-on-primary px-5 font-semibold text-primary no-underline"
            >
              Request a quote
            </Link>
            {wa && (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp us"
                className="grid h-[46px] w-[46px] place-items-center rounded-full border-2 border-on-primary/40 text-on-primary"
              >
                <Icon name="whatsapp" size={20} />
              </a>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
