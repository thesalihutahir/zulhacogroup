import Link from "next/link";
import site from "@/lib/site.json";
import { getPortfolio, getTestimonials } from "@/lib/content";
import Testimonials from "@/components/site/Testimonials";
import HomeActions from "@/components/site/HomeActions";
import WorldLogo from "@/components/shell/WorldLogo";
import { getSettings } from "@/lib/settings";
import { Icon } from "@/components/ui/core";
import { HeroCard, Section, IconCircle } from "@/components/ui/app";
import { waLink } from "@/lib/format";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;

const PRINCIPLES = [
  ["quote", "Written quotations", "Clear scope and price in writing before any work starts."],
  ["shield", "Confirmed specifications", "Proofs, sizes and details are approved before production begins."],
  ["truck", "Honest delivery", "Realistic timelines, delivery nationwide or collection from Kaduna."],
];
const LINE = {
  multimedia: "Design, photography, video and social content",
  apparel: "Tailoring, uniforms and branded merchandise",
  aid: "Education, community and humanitarian support",
};
const SHORT = { prints: "Prints", multimedia: "Multimedia", apparel: "Apparel", aid: "Aid" };

/** Home: the only screen that introduces the company. Short, app-like: hero, quick actions, divisions, how we work. */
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
  const [prints, ...others] = site.divisions;
  return (
    <div className="wrap pb-10 pt-2 lg:pt-4">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }}
      />

      <HeroCard className="relative overflow-hidden !p-7 sm:!p-10 lg:!p-14">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-6 hidden aspect-[2616/2544] h-[120%] bg-on-band/[0.06] sm:block"
          style={{
            WebkitMask: "url(/brand/logo-group.svg) center / contain no-repeat",
            mask: "url(/brand/logo-group.svg) center / contain no-repeat",
          }}
        />
        <h1 className="relative max-w-3xl !text-[clamp(2.4rem,8vw,4.5rem)] !leading-[1] !tracking-[-0.035em]">
          {c.tagline}
        </h1>
        <p className="relative mt-4 max-w-lg text-lg text-on-band/80">
          Printing, multimedia, apparel and community support from Kaduna, under one ethical standard.
        </p>
        <div className="relative mt-7 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/request-quote"
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-on-band px-7 font-semibold text-band no-underline transition-transform active:scale-[0.98]"
          >
            <Icon name="plus" size={20} />
            Request a quote
          </Link>
          <Link
            href="/track"
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border-2 border-on-band/30 px-7 font-semibold text-on-band no-underline transition-colors hover:border-on-band/60"
          >
            <Icon name="truck" size={20} />
            Track an order
          </Link>
        </div>
        <p className="relative mt-6 flex items-center gap-2 text-sm text-on-band/70">
          <Icon name="clock" size={16} />
          We aim to reply within {s.responseTargetMinutes} minutes in working hours.
        </p>
      </HeroCard>

      <div className="mt-3">
        <HomeActions whatsapp={waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.")} />
      </div>

      <Section title="Our divisions" id="divisions">
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <li className="col-span-2">
            <Link
              href="/divisions/prints"
              data-world="prints"
              className="group flex h-full min-h-[168px] flex-col justify-between gap-6 rounded-card bg-band p-5 text-on-band no-underline shadow-sm sm:p-6"
            >
              <span className="flex items-center justify-between">
                <WorldLogo world="prints" className="h-10 self-start" label="" />
                <span className="grid h-11 w-11 place-items-center rounded-full bg-on-band/10 transition-transform group-hover:translate-x-0.5">
                  <Icon name="arrow" size={20} />
                </span>
              </span>
              <span>
                <span className="block text-2xl font-semibold tracking-[-0.02em]">Zulhaco Prints</span>
                <span className="mt-1 block max-w-sm text-[15px] text-on-band/80">{prints.summary}</span>
              </span>
            </Link>
          </li>
          {others.map((d) => (
            <li key={d.slug} className={d.slug === "aid" ? "col-span-2 lg:col-span-1" : undefined}>
              <Link
                href={`/divisions/${d.slug}`}
                data-world={d.slug}
                className="flex h-full min-h-[168px] flex-col justify-between gap-6 rounded-card bg-band p-5 text-on-band no-underline shadow-sm"
              >
                <WorldLogo world={d.slug} className="h-9 self-start" label="" />
                <span>
                  <span className="block text-lg font-semibold leading-tight">{SHORT[d.slug]}</span>
                  <span className="mt-1 block text-[13px] leading-snug text-on-band/75">{LINE[d.slug]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="How we work" id="how">
        <ul className="grid gap-3 md:grid-cols-3">
          {PRINCIPLES.map(([icon, t, d]) => (
            <li key={t} className="flex gap-4 rounded-card bg-card p-4 shadow-sm md:block md:p-5">
              <IconCircle icon={icon} />
              <div>
                <h3 className="!text-[17px] !font-semibold md:mt-4">{t}</h3>
                <p className="mt-1 text-[15px] text-muted">{d}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      {shots.length > 0 && (
        <Section title="Recent work" action={{ href: "/portfolio", label: "See all" }} id="work">
          <ul className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            {shots.map((w) => (
              <li key={w.id} className="w-[64vw] max-w-[300px] shrink-0 snap-start">
                <img
                  src={w.images[0]}
                  alt={w.title}
                  loading="lazy"
                  className="aspect-[4/5] w-full rounded-card object-cover"
                />
                <p className="mt-2 text-sm font-medium">{w.title}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Testimonials items={kind} />

      <section aria-label="Company details" className="mt-6 rounded-card bg-card p-5 text-sm shadow-sm">
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Company", c.legal],
            ["Registration", `${c.rc} · incorporated ${c.incorporated} · SMEDAN-registered`],
            ["Office", "Rafin Guza, Kaduna"],
            ["Hours", (c.hours || []).join(" · ")],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-muted">{k}</dt>
              <dd className="mt-0.5 font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
