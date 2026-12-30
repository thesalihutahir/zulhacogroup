import Link from "next/link";
import { requestLink } from "@/lib/core/quote-divisions.js";
import { askUrl, divisionUrl, mainUrl } from "@/lib/core/division-address.js";
import { Button, Icon } from "@/components/ui/core";
import WorldImage from "@/components/ui/WorldImage";
import { Band, Heading } from "@/components/site/web";
import { JobExample, OfferList, WorkGrid } from "@/components/site/home";
import { OFFER, OFFER_INTRO, PRINTS_STEPS } from "@/lib/core/offer.js";
import { pagePictures } from "@/lib/core/site-pictures.js";
import { waLink } from "@/lib/format";

const CARE = [
  ["Understanding the brief", "We ask about your audience and purpose before we recommend a design or a finish."],
  ["Clear pricing", "We communicate prices and agreed specifications before work begins."],
  ["Attention to detail", "We pay attention to artwork, materials, production quality and finishing."],
  ["Accountability", "We take responsibility for your order and for any issue that arises during production."],
];
const pill = "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full px-7 font-semibold no-underline";

/** prints.zulhacogroup.com (30 Dec 2026): the principal division, in the words of the company profile. */
export default function PrintsHome({ d, settings = {}, children }) {
  // While Prints is switched off for requests (Settings > Request form), its buttons lead to the contact page.
  const ask = requestLink(settings, "prints"),
    quote = askUrl("prints", ask);
  const wa = waLink(settings.whatsapp, `Hello ${d.name}, I'd like to make an enquiry.`);
  return (
    <>
      <section className="relative overflow-hidden bg-band text-on-band">
        <div className="wrap band-in flex flex-col justify-center py-14 sm:py-20 lg:min-h-[640px] lg:w-full">
          <div className="lg:max-w-[46%]">
            <h1 className="!text-[clamp(2.75rem,6vw,4.75rem)] !font-bold !leading-[1] !tracking-[-0.04em]">
              Your Brand,
              <br />
              Our Craft.
            </h1>
            <p className="mt-6 max-w-[27em] text-[17px] leading-relaxed text-on-band/80">
              Printing, branding and packaging, from the first design to final delivery.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={quote} className={`${pill} bg-on-band text-band transition-transform active:scale-[0.98]`}>
                {ask.label}
              </Link>
              {wa && (
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${pill} border-2 border-on-band/30 text-on-band transition-colors hover:border-on-band/70`}
                >
                  <Icon name="whatsapp" size={20} />
                  WhatsApp us
                </a>
              )}
            </div>
          </div>
        </div>
        <div className="lg:absolute lg:inset-y-0 lg:right-0 lg:w-[50%]">
          <WorldImage
            name="prints-packaging"
            priority
            ratio="aspect-[4/3] lg:aspect-auto lg:h-full"
            className="rounded-tl-[120px] sm:rounded-tl-[200px] lg:rounded-tl-[320px]"
            sizes="(min-width: 1024px) 50vw, 100vw"
          />
        </div>
      </section>

      <Band id="services" className="scroll-mt-16" inner="grid gap-10 lg:grid-cols-[1fr_1.9fr] lg:gap-16">
        <div>
          <Heading title="What we offer" lead={OFFER_INTRO} />
          <Button href={quote} className="mt-6">
            {ask.label}
          </Button>
        </div>
        <OfferList items={OFFER} />
      </Band>

      <Band tone="alt" id="work">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Heading title="Some of our work" lead="Designed, produced or supplied by Zulhaco Prints." />
          <Button href={divisionUrl("prints", "/portfolio")} variant="outline">
            See all our work
          </Button>
        </div>
        <WorkGrid pictures={pagePictures("prints", settings.pictures)} />
      </Band>

      <Band id="process" inner="grid gap-12 lg:grid-cols-[1.35fr_1fr] lg:gap-20">
        <div>
          <Heading
            title="How we work"
            lead="Order on our website and follow every stage from your account, or speak to us directly."
          />
          <ol className="mt-8 grid gap-x-10 sm:grid-cols-2">
            {PRINTS_STEPS.map(([t, x], i) => (
              <li key={t} className="flex gap-4 border-t border-line py-5">
                <span className="w-4 shrink-0 text-[17px] font-semibold tabular-nums text-primary">{i + 1}</span>
                <div>
                  <h3 className="!text-[17px] !font-semibold !tracking-[-0.01em]">{t}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-muted">{x}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="self-center">
          <JobExample />
        </div>
      </Band>

      <Band tone="alt" id="care" inner="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div>
          <Heading title="Why customers choose us" />
          <dl className="mt-8 border-b border-line">
            {CARE.map(([t, x]) => (
              <div key={t} className="border-t border-line py-4">
                <dt className="text-[17px] font-semibold">{t}</dt>
                <dd className="mt-0.5 text-[15px] leading-relaxed text-muted">{x}</dd>
              </div>
            ))}
          </dl>
        </div>
        <WorldImage
          name="prints-design"
          ratio="aspect-[4/3]"
          className="rounded-[20px] rounded-br-[120px] sm:rounded-br-[200px]"
          sizes="(min-width: 1024px) 45vw, 100vw"
        />
      </Band>

      {children}

      <Band id="start" inner="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
        <Heading title="Tell us what you need." lead="You receive a clear quotation before any work begins." />
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button href={quote} size="lg">
            {ask.label}
          </Button>
          <Button href={mainUrl("/")} size="lg" variant="outline">
            Zulhaco Group
          </Button>
        </div>
      </Band>
    </>
  );
}
