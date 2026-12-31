import Link from "next/link";
import { requestLink } from "@/lib/core/quote-divisions.js";
import { askUrl, divisionUrl, mainUrl } from "@/lib/core/division-address.js";
import site from "@/lib/site.json";
import { Button, Icon } from "@/components/ui/core";
import WorldImage from "@/components/ui/WorldImage";
import { Band, Heading } from "@/components/site/web";
import { JobExample, OfferCards, WorkGrid } from "@/components/site/home";
import { DIVISION_WORDS, PRINTS_STEPS } from "@/lib/core/offer.js";
import { pagePictures } from "@/lib/core/site-pictures.js";
import { serviceImage } from "@/lib/images";
import { waLink } from "@/lib/format";

/* One website template for every division (30 Dec 2026, second direction): a full picture on top, a picture for
   each kind of work it offers, finished work, then how it works. A page speaks only about its own division; the whole
   company is on the Group's home page. The division's colour world recolours all of it. */

const CONFIG = {
  prints: { hero: "prints-packaging", mobile: false, at: "object-[60%_50%]", steps: PRINTS_STEPS },
  multimedia: {
    hero: "mm-hero",
    mobile: true,
    at: "object-[70%_50%]",
    steps: [
      ["Share your brief", "Tell us the occasion or the product, the date and where it will be used."],
      ["Receive a clear quotation", "We agree the scope, the date and the price before we start."],
      ["Plan and shoot", "We plan the day with you, then film, photograph or design."],
      ["Edit and review", "You see the work and tell us what to change."],
      ["Final delivery", "You receive the finished files, ready to use."],
    ],
  },
  apparel: {
    hero: "ap-hero",
    mobile: true,
    at: "object-[75%_50%]",
    steps: [
      ["Tell us what you need", "Choose the item, the quantity, the fabric and the colours."],
      ["Receive a clear quotation", "We agree the details and the price before any work begins."],
      ["Confirm sizes and sample", "Send a size list or arrange measurements. Uniform orders have a sample first."],
      ["Production", "Your clothing is made to the sizes and sample you approved."],
      ["Delivery or collection", "We check the order against what you approved, then hand it over."],
    ],
  },
  aid: {
    hero: "aid-hero",
    mobile: true,
    at: "object-[60%_50%]",
    ways: [
      ["Partnership", "Partner with us", "Work with us to reach more people."],
      ["Propose an initiative", "Propose an initiative", "Tell us about a need we could help with."],
      ["Volunteer", "Volunteer", "Offer your time and skills."],
    ],
  },
};
const pill =
  "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full px-6 font-semibold no-underline transition sm:px-7";

export default function DivisionHome({ d, services = [], work = [], settings = {}, children }) {
  const slug = d.slug,
    cfg = CONFIG[slug],
    words = DIVISION_WORDS[slug],
    aid = slug === "aid";
  // While the division is switched off for requests (Settings > Request form), its buttons lead to the contact page.
  const ask = requestLink(settings, slug),
    quote = askUrl(slug, ask);
  const wa = waLink(settings.whatsapp, `Hello ${d.name}, I'd like to make an enquiry.`);
  const offer = services.map((s, i) => ({
    name: s.title,
    src: s.images?.[0],
    image: serviceImage(slug, i),
    href: divisionUrl(slug, `/services/${s.slug}`),
  }));
  // Real work only: the pictures staff chose for the page, or the division's published projects.
  const shots = pagePictures(slug, settings.pictures).length
    ? pagePictures(slug, settings.pictures)
    : work.filter((w) => w.images?.[0]).map((w) => ({ id: w.id, src: w.images[0], alt: w.title, own: true }));
  const grid = shots.length >= 8 ? shots.slice(0, 8) : shots.slice(0, 4);

  return (
    <>
      <section className="relative isolate flex min-h-[min(600px,calc(100svh-68px))] items-end overflow-hidden bg-band text-on-band sm:min-h-[640px] lg:min-h-[720px] lg:items-center">
        <div className="absolute inset-0 -z-10">
          <WorldImage
            name={cfg.hero}
            mobile={cfg.mobile}
            priority
            ratio="h-full"
            className={`absolute inset-0 ${cfg.at}`}
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-band from-30% via-band/65 via-55% to-band/0 lg:bg-gradient-to-r lg:from-30% lg:via-55%"
          />
        </div>
        <div className="wrap band-in py-12 lg:py-20">
          <h1 className="max-w-[9em] !text-[clamp(2.75rem,7vw,5.5rem)] !font-bold !leading-[0.98] !tracking-[-0.04em]">
            {d.tagline || words.headline}
          </h1>
          <p className="mt-5 max-w-[26em] text-[17px] leading-relaxed text-on-band/90 sm:text-[19px]">{words.does}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {aid && settings.donationsEnabled && (
              <Link href={mainUrl("/donate")} className={`${pill} bg-on-band text-band active:scale-[0.98]`}>
                Donate
              </Link>
            )}
            <Link
              href={aid ? askUrl("aid", requestLink(settings, "aid", { type: "Partnership" })) : quote}
              className={`${pill} ${aid && settings.donationsEnabled ? "border-2 border-on-band/40 text-on-band hover:border-on-band/80" : "bg-on-band text-band active:scale-[0.98]"}`}
            >
              {aid ? "Get involved" : ask.label}
            </Link>
            {wa && !aid && (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className={`${pill} border-2 border-on-band/40 text-on-band hover:border-on-band/80`}
              >
                <Icon name="whatsapp" size={20} />
                WhatsApp us
              </a>
            )}
          </div>
        </div>
      </section>

      {offer.length > 0 && (
        <Band id="services" className="scroll-mt-16">
          <Heading title={aid ? "Where we put our effort" : "What we offer"} lead={words.lead} />
          <OfferCards items={offer} />
        </Band>
      )}

      {grid.length >= 4 && (
        <Band tone="alt" id="work">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Heading title="Our work" />
            <Button href={divisionUrl(slug, "/portfolio")} variant="outline">
              See all our work
            </Button>
          </div>
          <WorkGrid pictures={grid} />
        </Band>
      )}

      {cfg.steps && (
        <Band
          id="process"
          tone={grid.length >= 4 ? "page" : "alt"}
          inner="grid gap-12 lg:grid-cols-[1fr_1.15fr] lg:gap-20"
        >
          <div className="lg:sticky lg:top-28 lg:self-start">
            <Heading
              title="How we work"
              lead={
                ask.open
                  ? "Follow every stage live from your account on our website, or speak to us directly."
                  : "Speak to us and we will guide you through every stage."
              }
            />
            {slug === "prints" && (
              <div className="mt-10 hidden lg:block">
                <JobExample />
              </div>
            )}
          </div>
          <ol>
            {cfg.steps.map(([t, x], i) => (
              <li key={t} className="flex gap-5 border-b border-line py-6 first:pt-0 last:border-0 sm:gap-10 sm:py-7">
                <span className="w-[1.2em] shrink-0 text-[clamp(2.25rem,4vw,3.25rem)] font-bold leading-none tracking-[-0.04em] tabular-nums text-primary">
                  {i + 1}
                </span>
                <div className="pt-1">
                  <h3 className="!text-[20px] !font-semibold !tracking-[-0.02em]">{t}</h3>
                  <p className="mt-1.5 max-w-[32em] text-base leading-relaxed text-muted sm:text-[16px]">{x}</p>
                </div>
              </li>
            ))}
          </ol>
        </Band>
      )}

      {aid && (
        <Band tone="alt" id="help">
          <Heading title="Join the work" />
          <ul className="mt-10 grid gap-10 md:grid-cols-3">
            {cfg.ways.map(([type, t, x]) => (
              <li key={t}>
                <h3 className="!text-[20px] !font-semibold !tracking-[-0.02em]">{t}</h3>
                <p className="mt-1.5 text-[16px] text-muted">{x}</p>
                <Button href={askUrl("aid", requestLink(settings, "aid", { type }))} variant="outline" className="mt-4">
                  Start
                </Button>
              </li>
            ))}
          </ul>
        </Band>
      )}

      {children}

      {aid ? (
        <Band id="trust" inner="grid gap-6 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
          <Heading title="Properly authorised, properly recorded" />
          <div className="space-y-3 text-[17px] leading-relaxed text-muted">
            <p>
              Contributions, donations and programme spending are authorised and recorded, and reported through our
              governance process.
            </p>
            <p>
              Zulhaco Aid is a division of {site.company.legal} ({site.company.rc}). It is not a separately registered
              non-governmental organisation.
            </p>
          </div>
        </Band>
      ) : (
        <Band tone="dark" id="start" inner="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="!text-[clamp(2rem,4.5vw,3.25rem)] !font-bold !leading-[1.05] !tracking-[-0.04em]">
              Tell us what you need.
            </h2>
            <p className="mt-3 text-[17px] text-on-band/80">
              You receive a clear quotation before any work begins.
              {ask.open && " You don’t need an account to ask."}
            </p>
          </div>
          <Link href={quote} className={`${pill} bg-on-band text-band active:scale-[0.98]`}>
            {ask.label}
          </Link>
        </Band>
      )}
    </>
  );
}
