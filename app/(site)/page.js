import Link from "next/link";
import site from "@/lib/site.json";
import { getTestimonials } from "@/lib/content";
import Testimonials from "@/components/site/Testimonials";
import WorldImage from "@/components/ui/WorldImage";
import { getSettings } from "@/lib/settings";
import { Button, Icon } from "@/components/ui/core";
import { Band, Heading } from "@/components/site/web";
import { JobExample, OfferList, WorkGrid } from "@/components/site/home";
import { OFFER, OFFER_INTRO } from "@/lib/core/offer.js";
import { pagePictures } from "@/lib/core/site-pictures.js";
import { waLink } from "@/lib/format";
import { divisionUrl } from "@/lib/core/division-address.js";
import { HERO_OF } from "@/lib/images";
import Facts from "@/components/site/Facts";
import { groupMeta, homeFacts } from "@/lib/seo";
import { replyWithin } from "@/lib/core/hours-view.js";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = groupMeta("/", {
  title: "Zulhaco Group | Printing, Branding and Packaging in Kaduna, Nigeria",
  description:
    "Printing, branding, packaging and creative solutions for businesses, organisations and individuals. Order online and follow your job from quotation to delivery.",
});

const VALUES = [
  ["Integrity", "Being honest in our dealings, keeping our promises and taking responsibility for our work."],
  ["Quality", "Paying attention to detail and delivering work that meets agreed standards."],
  ["Innovation", "Adopting useful technologies and finding better ways to serve our customers."],
  ["Customer satisfaction", "Listening to our customers and treating their expectations with care."],
  ["Community impact", "Contributing to society through responsible business and charitable initiatives."],
];

/** Home (30 Dec 2026): what the company does, in the words of the company profile. Few sections, website pictures in
 *  the main places and finished work in one grid. The company's story is never told on public pages. */
export default async function Home() {
  const [s, kind] = await Promise.all([getSettings(), getTestimonials()]);
  const wa = waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.");
  const others = site.divisions.filter((d) => d.slug !== "prints");
  return (
    <>
      <Facts of={homeFacts(s)} />

      <section className="relative overflow-hidden bg-page">
        <div className="wrap band-in flex flex-col justify-center py-12 sm:py-20 lg:min-h-[640px]">
          <div className="lg:max-w-[46%]">
            <h1 className="!text-[clamp(2.375rem,4.4vw,3.75rem)] !font-bold !leading-[1.04] !tracking-[-0.04em]">
              Printing, branding, packaging and creative solutions.
            </h1>
            <p className="mt-6 max-w-[27em] text-[17px] leading-relaxed text-muted">
              We help businesses, organisations and individuals present themselves professionally.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button href="/request-quote" size="lg">
                Request a quote
              </Button>
              <Button href="#offer" size="lg" variant="outline">
                What we offer
              </Button>
            </div>
          </div>
        </div>
        <div className="lg:absolute lg:inset-y-0 lg:right-0 lg:w-[50%]">
          <WorldImage
            name="group-hero"
            priority
            ratio="aspect-[4/3] lg:aspect-auto lg:h-full"
            className="rounded-bl-[120px] object-[82%_50%] sm:rounded-bl-[200px] lg:rounded-bl-[320px]"
            sizes="(min-width: 1024px) 80vw, 130vw"
          />
        </div>
      </section>

      <Band id="offer" className="scroll-mt-16" inner="grid gap-10 lg:grid-cols-[1fr_1.9fr] lg:gap-16">
        <div>
          <Heading title="What we offer" lead={`${OFFER_INTRO} Zulhaco Prints handles all of it.`} />
          <Button href={divisionUrl("prints")} variant="outline" className="mt-6">
            Visit Zulhaco Prints
            <Icon name="right" size={16} />
          </Button>
        </div>
        <OfferList items={OFFER} href={divisionUrl("prints")} />
      </Band>

      <Band tone="alt" id="work">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Heading title="Made for our customers" />
          <Button href="/portfolio" variant="outline">
            See our work
          </Button>
        </div>
        <WorkGrid pictures={pagePictures("group", s.pictures)} />
      </Band>

      <Band tone="dark" id="online" inner="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <Heading title="Order online. Follow it live." />
          <div className="mt-4 max-w-[34em] space-y-4 text-[17px] leading-relaxed text-on-band/80">
            <p>
              Send your request on our website, accept your quotation, approve your design and pay, all from your own
              account. You see each stage of the job as it happens, until it is in your hands.
            </p>
            <p>
              Our team runs every order, payment and record on our own management system, so each job has a complete
              record from the first message to delivery.
            </p>
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/request-quote"
              className="inline-flex min-h-[52px] items-center rounded-full bg-on-band px-7 font-semibold text-band no-underline transition-transform active:scale-[0.98]"
            >
              Start an order
            </Link>
            <Link
              href="/account"
              className="inline-flex min-h-[52px] items-center rounded-full border-2 border-on-band/35 px-7 font-semibold text-on-band no-underline transition-colors hover:border-on-band/70"
            >
              Follow a job
            </Link>
          </div>
        </div>
        <JobExample />
      </Band>

      <Band id="values" inner="grid gap-10 lg:grid-cols-2 lg:gap-16">
        <WorldImage
          name="group-ethics"
          ratio="aspect-[4/3] lg:aspect-auto lg:h-full"
          className="rounded-[20px] rounded-br-[120px] sm:rounded-br-[200px]"
          sizes="(min-width: 1024px) 45vw, 100vw"
        />
        <div>
          <Heading
            title="Ethics at Heart, Value in Hand."
            lead="Our approach to business is guided by Islamic principles and a commitment to honesty, fairness and responsibility."
          />
          <dl className="mt-8 border-b border-line">
            {VALUES.map(([t, d]) => (
              <div key={t} className="grid gap-x-6 gap-y-1 border-t border-line py-4 sm:grid-cols-[170px_1fr]">
                <dt className="text-[15px] font-semibold">{t}</dt>
                <dd className="text-[15px] leading-relaxed text-muted">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Band>

      <Band tone="alt" id="divisions">
        <Heading
          title="The rest of the Group"
          lead="Zulhaco Prints is our principal division. We are developing the other three progressively."
        />
        <ul className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
          {others.map((d) => (
            <li key={d.slug}>
              <WorldImage
                name={HERO_OF[d.slug]}
                ratio="aspect-[16/10]"
                className="rounded-[20px]"
                sizes="(min-width: 768px) 30vw, 100vw"
              />
              <h3 className="mt-5 !text-[19px] !font-semibold !tracking-[-0.015em]">{d.name}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{d.summary}</p>
              <Button href={divisionUrl(d.slug)} variant="outline" className="mt-4">
                Visit {d.name.replace("Zulhaco ", "")}
              </Button>
            </li>
          ))}
        </ul>
      </Band>

      <Testimonials items={kind} />

      <Band id="start" inner="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
        <Heading
          title="Tell us what you need."
          lead={`You receive a clear quotation before any work begins. We aim to reply ${replyWithin(s.responseTargetMinutes)}.`}
        />
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button href="/request-quote" size="lg">
            Request a quote
          </Button>
          {wa && (
            <Button href={wa} target="_blank" rel="noopener noreferrer" size="lg" variant="outline" icon="whatsapp">
              WhatsApp us
            </Button>
          )}
        </div>
      </Band>
    </>
  );
}
