import Link from "next/link";
import site from "@/lib/site.json";
import { getTestimonials } from "@/lib/content";
import Testimonials from "@/components/site/Testimonials";
import WorldImage from "@/components/ui/WorldImage";
import { getSettings } from "@/lib/settings";
import { Button } from "@/components/ui/core";
import { Band, Heading } from "@/components/site/web";
import GroupHero from "@/components/site/GroupHero";
import { WorkGrid } from "@/components/site/home";
import { requestLink } from "@/lib/core/quote-divisions.js";
import { DIVISION_WORDS } from "@/lib/core/offer.js";
import { pagePictures } from "@/lib/core/site-pictures.js";
import { waLink } from "@/lib/format";
import { divisionUrl } from "@/lib/core/division-address.js";
import { DIVISION_SHORT } from "@/lib/world";
import AccountLinks from "@/components/site/AccountLinks";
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

      <GroupHero ask={requestLink(s)} />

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
            title="One standard for every division."
            lead="All four work by the same principles: honesty, fairness and responsibility, guided by Islamic business ethics."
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
            ["Ask", "Send your request on our website. You don’t need an account to ask."],
            ["Agree", "Receive a clear quotation, accept it and pay from your account."],
            ["Follow", "See every stage of your job live, until it is in your hands."],
          ].map(([t, x]) => (
            <li key={t}>
              <h3 className="!text-[clamp(1.75rem,3vw,2.25rem)] !font-bold !tracking-[-0.035em]">{t}</h3>
              <p className="mt-2 max-w-[24em] text-[17px] leading-relaxed text-on-band/80">{x}</p>
            </li>
          ))}
        </ol>
        <AccountLinks />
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
