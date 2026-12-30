import Link from "next/link";
import site from "@/lib/site.json";
import { getTestimonials } from "@/lib/content";
import Testimonials from "@/components/site/Testimonials";
import WorldImage from "@/components/ui/WorldImage";
import { getSettings } from "@/lib/settings";
import { Button, Icon } from "@/components/ui/core";
import { Band, Heading } from "@/components/site/web";
import { WorkGrid } from "@/components/site/home";
import { DIVISION_WORDS } from "@/lib/core/offer.js";
import { pagePictures } from "@/lib/core/site-pictures.js";
import { waLink } from "@/lib/format";
import { divisionUrl } from "@/lib/core/division-address.js";
import { DIVISION_SHORT } from "@/lib/world";
import Facts from "@/components/site/Facts";
import { groupMeta, homeFacts } from "@/lib/seo";
import { replyWithin } from "@/lib/core/hours-view.js";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = groupMeta("/", {
  title: "Zulhaco Group | Printing, Media, Apparel and Community in Kaduna",
  description:
    "Zulhaco Group brings four divisions together in Kaduna, Nigeria: Zulhaco Prints, Zulhaco Multimedia, Zulhaco Apparel and Zulhaco Aid.",
});

const PANELS = { prints: "prints-packaging", multimedia: "mm-hero", apparel: "ap-merch", aid: "aid-education" };
const AT = { multimedia: "object-[78%_50%]", apparel: "object-[30%_50%]", aid: "object-[70%_50%]" };
const VALUES = [
  ["Integrity", "Being honest in our dealings and keeping our promises."],
  ["Quality", "Delivering work that meets agreed standards."],
  ["Innovation", "Finding better ways to serve our customers."],
  ["Customer satisfaction", "Treating every expectation with care."],
  ["Community impact", "Contributing positively to society."],
];

/** Home (30 Dec 2026, second direction): the whole company. Every section speaks for all four divisions; what one
 *  division does in detail is on that division's own page. The company's story is never told on public pages. */
export default async function Home() {
  const [s, kind] = await Promise.all([getSettings(), getTestimonials()]);
  const wa = waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.");
  return (
    <>
      <Facts of={homeFacts(s)} />

      <section className="bg-page pb-14 pt-12 sm:pb-20 sm:pt-16">
        <div className="wrap band-in">
          <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-16">
            <h1 className="!text-[clamp(2.75rem,7vw,5.5rem)] !font-bold !leading-[0.98] !tracking-[-0.04em]">
              Four divisions.
              <br />
              One standard.
            </h1>
            <p className="max-w-[32em] text-[17px] leading-relaxed text-muted lg:pb-2">
              Zulhaco Group brings printing, multimedia, apparel and community support together in Kaduna, Nigeria, to
              help businesses, organisations and individuals.
            </p>
          </div>
          <ul className="mt-9 grid grid-cols-2 gap-3 sm:mt-12 sm:gap-4 lg:flex lg:h-[480px]">
            {site.divisions.map((d) => (
              <li
                key={d.slug}
                data-world={d.slug}
                className="lg:min-w-0 lg:flex-1 lg:transition-[flex-grow] lg:duration-500 lg:ease-out lg:hover:grow-[1.6] lg:focus-within:grow-[1.6]"
              >
                <Link
                  href={divisionUrl(d.slug)}
                  className="relative flex h-[56vw] max-h-[340px] items-end overflow-hidden rounded-[24px] bg-band text-on-band no-underline lg:h-full lg:max-h-none"
                >
                  <WorldImage
                    name={PANELS[d.slug]}
                    priority
                    ratio="h-full"
                    className={`absolute inset-0 ${AT[d.slug] || ""}`}
                    sizes="(min-width: 1024px) 700px, 70vw"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-band via-band/25 to-band/0"
                  />
                  <span className="relative flex w-full items-center justify-between gap-2 p-4 sm:p-6">
                    <span className="text-[19px] font-semibold tracking-[-0.02em] sm:text-[24px]">
                      {DIVISION_SHORT[d.slug]}
                    </span>
                    <Icon name="right" size={16} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Band tone="alt" id="divisions" className="scroll-mt-16">
        <Heading
          title="What each division does"
          lead="Choose the one you need. Each has its own page with everything it offers."
        />
        <ul className="mt-10 grid gap-3 sm:gap-4 md:grid-cols-2">
          {site.divisions.map((d) => (
            <li
              key={d.slug}
              data-world={d.slug}
              className="flex flex-col items-start rounded-[24px] bg-band p-6 text-on-band sm:p-9"
            >
              <h3 className="!text-[clamp(1.5rem,2.6vw,2rem)] !font-bold !leading-[1.1] !tracking-[-0.035em]">
                {d.name}
              </h3>
              <p className="mt-3 max-w-[30em] text-[17px] leading-relaxed text-on-band/85">
                {DIVISION_WORDS[d.slug].does}
              </p>
              <div className="mt-auto pt-9">
                <Link
                  href={divisionUrl(d.slug)}
                  className="inline-flex min-h-[48px] items-center rounded-full border-2 border-on-band/35 px-6 font-semibold text-on-band no-underline transition-colors hover:border-on-band/80"
                >
                  Visit {DIVISION_SHORT[d.slug]}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </Band>

      <Band id="standard" inner="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-16">
        <div>
          <Heading
            title="Ethics at Heart, Value in Hand."
            lead="Every division works by the same principles: honesty, fairness and responsibility, guided by Islamic business ethics."
          />
          <dl className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {VALUES.map(([t, d]) => (
              <div key={t}>
                <dt className="text-[17px] font-semibold">{t}</dt>
                <dd className="mt-0.5 text-[15px] leading-relaxed text-muted">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
        <WorldImage
          name="group-ethics"
          ratio="aspect-[4/3]"
          className="rounded-[24px]"
          sizes="(min-width: 1024px) 50vw, 100vw"
        />
      </Band>

      <Band tone="dark" id="online">
        <Heading title="One account for the whole Group." className="!max-w-3xl" />
        <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-12">
          {[
            ["Ask", "Send your request on our website and choose the division you need."],
            ["Agree", "Receive a clear quotation, accept it and pay from your account."],
            ["Follow", "See every stage of your job live, until it is in your hands."],
          ].map(([t, x]) => (
            <li key={t}>
              <h3 className="!text-[clamp(1.75rem,3vw,2.25rem)] !font-bold !tracking-[-0.035em]">{t}</h3>
              <p className="mt-2 max-w-[24em] text-[17px] leading-relaxed text-on-band/80">{x}</p>
            </li>
          ))}
        </ol>
        <p className="mt-10 max-w-[46em] border-t border-on-band/20 pt-6 text-[15px] leading-relaxed text-on-band/75">
          Our staff run every division&rsquo;s orders, payments and records on one management system that we built
          ourselves.
        </p>
      </Band>

      <Band id="work">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Heading title="Recent work" />
          <Button href="/portfolio" variant="outline">
            See our work
          </Button>
        </div>
        <WorkGrid pictures={pagePictures("group", s.pictures)} />
      </Band>

      <Testimonials items={kind} />

      <Band tone="alt" id="start" inner="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
        <Heading
          title="Tell us what you need."
          lead={`We will point you to the right division. We aim to reply ${replyWithin(s.responseTargetMinutes)}.`}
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
