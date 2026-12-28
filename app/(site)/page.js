import Link from "next/link";
import site from "@/lib/site.json";
import { getPortfolio, getTestimonials } from "@/lib/content";
import Testimonials from "@/components/site/Testimonials";
import WorldImage from "@/components/ui/WorldImage";
import { getSettings } from "@/lib/settings";
import { Button, Icon } from "@/components/ui/core";
import { Band, Heading, MoreLink, DivisionMark } from "@/components/site/web";
import { waLink } from "@/lib/format";
import { divisionUrl } from "@/lib/core/division-address.js";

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
      streetAddress: "Nc2 Jama’a Road, by Lagos Street, Kaduna North",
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

      <Band className="!pt-10 sm:!pt-14 lg:!pt-16" inner="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <div>
          <p className="mb-4 text-sm font-semibold text-primary">Zulhaco Group · Kaduna, Nigeria</p>
          <Heading
            as="h1"
            title="Printing, media, apparel and community support, done honestly."
            lead={`${c.legal} brings four divisions together under one standard: written quotes, approved proofs and realistic timelines.`}
          />
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button href="/services" size="lg" icon="grid">
              Explore our services
            </Button>
            <Button href="/request-quote" size="lg" variant="outline">
              Request a quote
            </Button>
          </div>
        </div>
        <WorldImage
          name="group-hero"
          mobile
          alt=""
          priority
          ratio="aspect-[4/5] sm:aspect-[16/11] lg:aspect-[1/1]"
          className="overflow-hidden rounded-[20px]"
          sizes="(min-width: 1024px) 45vw, 100vw"
        />
      </Band>

      <Band tone="alt" id="what-we-do">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <Heading title="What we do" lead="Four divisions, each with its own team and prices." />
          <Button href="/services" icon="grid" className="hidden lg:inline-flex">
            Explore our services
          </Button>
        </div>
        <ul className="mt-8 grid lg:grid-cols-2 lg:gap-x-12">
          {site.divisions.map((d) => (
            <li
              key={d.slug}
              data-world={d.slug}
              className="flex gap-4 border-t border-line py-6 last:border-b lg:[&:nth-last-child(2)]:border-b"
            >
              <DivisionMark world={d.slug} />
              <div className="min-w-0">
                <h3 className="!text-lg !font-bold !tracking-[-0.02em]">{d.name}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-muted">{d.summary}</p>
                <MoreLink href={divisionUrl(d.slug)} className="mt-2.5">
                  Learn more
                </MoreLink>
              </div>
            </li>
          ))}
        </ul>
        <Button href="/services" size="lg" icon="grid" block className="mt-8 lg:hidden">
          Explore our services
        </Button>
      </Band>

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

      <Band tone="alt" id="how">
        <Heading title="How it works" />
        <ol className="mt-8 grid lg:grid-cols-4 lg:gap-8">
          {site.steps.map((st, i) => (
            <li key={st.t} className="border-t border-line py-5">
              <span className="text-[15px] font-bold tabular-nums text-primary">0{i + 1}</span>
              <h3 className="mt-1.5 !text-[17px] !font-semibold !tracking-[-0.01em]">{st.t}</h3>
              <p className="mt-1 text-[15px] leading-relaxed text-muted">{st.d}</p>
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

      <Band tone="dark" inner="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl">
          <h2 className="!text-[clamp(1.875rem,4vw,2.5rem)] !font-bold !leading-[1.1] !tracking-[-0.035em]">
            Have a job in mind?
          </h2>
          <p className="mt-3 text-[17px] leading-relaxed text-on-band/75">
            Send us the details and get a written quote. We aim to reply within {s.responseTargetMinutes} minutes in
            working hours.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/request-quote"
            className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-on-band px-7 font-semibold text-band no-underline transition-transform active:scale-[0.98]"
          >
            Request a quote
          </Link>
          {wa && (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border-2 border-on-band/35 px-7 font-semibold text-on-band no-underline transition-colors hover:border-on-band/70"
            >
              <Icon name="whatsapp" size={20} />
              WhatsApp us
            </a>
          )}
        </div>
      </Band>
    </>
  );
}
