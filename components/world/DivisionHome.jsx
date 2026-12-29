import Link from "next/link";
import { requestLink } from "@/lib/core/quote-divisions.js";
import { askUrl, divisionUrl, mainUrl } from "@/lib/core/division-address.js";
import site from "@/lib/site.json";
import { Icon } from "@/components/ui/core";
import WorldImage from "@/components/ui/WorldImage";
import { Band, Heading, MoreLink } from "@/components/site/web";
import { FORM_FIELDS } from "@/lib/forms";
import { serviceImage, imageSrc, HERO_OF } from "@/lib/images";
import { waLink } from "@/lib/format";

/* One website template for every division (23 Dec 2026 website look: open sections, no cards). The division's colour
   world recolours all of it. */

const CONFIG = {
  prints: {
    ask: "What do you need printed?",
    chip: "product",
    // Printing is produced with partners for now, so the steps describe what the customer sees, not who runs the press.
    steps: [
      "Tell us what you need",
      "Receive a written quote",
      "Approve your proof",
      "Your job goes into production",
      "Delivery or collection",
    ],
  },
  multimedia: {
    ask: "What are you planning?",
    chip: "projectType",
    steps: ["Share your brief", "Receive a written quote", "Plan and shoot", "Edit and review", "Final delivery"],
  },
  apparel: {
    ask: "What do you need made?",
    chip: "items",
    steps: [
      "Tell us your needs",
      "Receive a written quote",
      "Confirm sizes and sample",
      "Production",
      "Delivery or collection",
    ],
    notes: [
      ["users", "Send a size list", "Organisations can send names and sizes in one go."],
      ["edit", "Arrange measurements", "Prefer a fitting? Tell us and we will arrange it."],
      ["check", "Confirm a sample", "For uniform orders, a sample is approved before production."],
    ],
  },
  aid: {
    headline: "Education. Community. Care.",
    focus: [
      [
        "book",
        "Educational support",
        "Support for learning-related initiatives and beneficial educational activities.",
      ],
      ["users", "Community development", "Initiatives that respond to identified local needs."],
      ["heart", "Humanitarian assistance", "Support for individuals and communities facing hardship."],
      ["globe", "Charitable initiatives", "Donations, outreach and community assistance programmes."],
    ],
    ways: [
      ["Partnership", "Partner with us", "Work with us to reach more people.", "users"],
      ["Propose an initiative", "Propose an initiative", "Tell us about a need we could help with.", "edit"],
      ["Volunteer", "Volunteer", "Offer your time and skills.", "heart"],
    ],
  },
};

const Thumb = ({ s, slug, i }) => (
  <img
    src={s.images?.[0] || imageSrc(serviceImage(slug, i))}
    alt=""
    loading="lazy"
    className="h-16 w-16 shrink-0 rounded-2xl object-cover"
  />
);

const H3 = ({ children, className = "" }) => (
  <h3 className={`!text-[17px] !font-semibold !tracking-[-0.01em] ${className}`}>{children}</h3>
);

const onBand =
  "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full px-7 font-semibold no-underline";

export default function DivisionHome({ d, services = [], work = [], settings = {}, children }) {
  const slug = d.slug;
  const cfg = CONFIG[slug] || {};
  // While the division is switched off for requests (Settings > Request form), its buttons lead to the contact page.
  const ask = requestLink(settings, slug),
    quote = askUrl(slug, ask);
  const chipField = cfg.chip && FORM_FIELDS[slug]?.find((x) => x.key === cfg.chip);
  const chips = chipField && ask.open ? chipField.options.filter((o) => o !== "Other") : [];
  const aid = slug === "aid";
  const shots = work.filter((w) => w.images?.[0]).slice(0, 8);
  const c = site.company;
  const wa = waLink(settings.whatsapp, `Hello ${d.name}, I'd like to make an enquiry.`);
  let alt = false; // sections alternate between the page and panel colours
  const tone = () => ((alt = !alt) ? "page" : "alt");

  return (
    <>
      <Band tone="dark" className="!pb-12 !pt-10 sm:!pt-16" inner="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
        <div>
          {/* Taglines only where the founders approved one; otherwise the division's name leads. */}
          {(d.tagline || cfg.headline) && <p className="text-sm font-medium text-on-band/70">{d.name}</p>}
          <h1
            className={`max-w-2xl !text-[clamp(2.25rem,6vw,3.5rem)] !font-bold !leading-[1.03] !tracking-[-0.04em] ${d.tagline || cfg.headline ? "mt-2" : ""}`}
          >
            {d.tagline || cfg.headline || d.name}
          </h1>
          <p className="mt-4 max-w-lg text-[17px] leading-relaxed text-on-band/80">{d.summary}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {aid ? (
              <>
                {settings.donationsEnabled && (
                  <Link href={mainUrl("/donate")} className={`${onBand} bg-on-band text-band`}>
                    <Icon name="heart" size={20} />
                    Donate
                  </Link>
                )}
                <Link
                  href={askUrl("aid", requestLink(settings, "aid", { type: "Partnership" }))}
                  className={`${onBand} ${settings.donationsEnabled ? "border-2 border-on-band/30 text-on-band" : "bg-on-band text-band"}`}
                >
                  Get involved
                </Link>
              </>
            ) : (
              <>
                <Link href={quote} className={`${onBand} bg-on-band text-band`}>
                  {ask.label}
                </Link>
                {wa && (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${onBand} border-2 border-on-band/30 text-on-band`}
                  >
                    <Icon name="whatsapp" size={20} />
                    WhatsApp us
                  </a>
                )}
              </>
            )}
          </div>
        </div>
        {HERO_OF[slug] && (
          <WorldImage
            name={HERO_OF[slug]}
            alt=""
            ratio="aspect-[4/3]"
            priority
            className="rounded-[20px]"
            sizes="(min-width: 1024px) 45vw, 100vw"
          />
        )}
      </Band>

      {chips.length > 0 && (
        <Band tone={tone()} id="start" className="!py-12 sm:!py-14">
          <Heading title={cfg.ask} lead="Pick one to start your quote with it filled in." />
          <ul className="mt-6 flex flex-wrap gap-2">
            {chips.map((p) => (
              <li key={p}>
                <Link
                  href={askUrl(slug, requestLink(settings, slug, { [cfg.chip]: p }))}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line px-4 text-base text-fg no-underline transition-colors hover:border-fg"
                >
                  {p}
                </Link>
              </li>
            ))}
          </ul>
        </Band>
      )}

      {aid ? (
        <Band tone={tone()} id="services">
          <Heading title="Where we put our effort" />
          <ul className="mt-8 grid sm:grid-cols-2 sm:gap-x-12">
            {cfg.focus.map(([icon, t, x]) => (
              <li key={t} className="flex gap-4 border-t border-line py-6">
                <Icon name={icon} size={24} className="mt-0.5 shrink-0 text-primary" />
                <div>
                  <H3>{t}</H3>
                  <p className="mt-1 text-[15px] leading-relaxed text-muted">{x}</p>
                </div>
              </li>
            ))}
          </ul>
        </Band>
      ) : (
        services.length > 0 && (
          <Band tone={tone()} id="services">
            <Heading title="Services" />
            <ul className="mt-8 grid sm:grid-cols-2 sm:gap-x-12" aria-label={`${d.name} services`}>
              {services.map((s, i) => (
                <li key={s.id} className="border-t border-line">
                  <Link
                    href={divisionUrl(slug, `/services/${s.slug}`)}
                    className="group flex items-center gap-4 py-5 text-fg no-underline"
                  >
                    <Thumb s={s} slug={slug} i={i} />
                    <div className="min-w-0 flex-1">
                      <H3 className="group-hover:underline">{s.title}</H3>
                      <p className="mt-0.5 text-[15px] text-muted">
                        {s.summary || (ask.open ? "Request a quote" : "Contact us about this")}
                      </p>
                    </div>
                    <Icon name="right" size={16} className="shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </Band>
        )
      )}

      {aid && (
        <Band tone={tone()} id="help">
          <Heading title="Join the work" />
          <ul className="mt-8 grid md:grid-cols-3 md:gap-x-12">
            {cfg.ways.map(([type, t, x, icon]) => (
              <li key={t} className="flex gap-4 border-t border-line py-6">
                <Icon name={icon} size={24} className="mt-0.5 shrink-0 text-primary" />
                <div>
                  <H3>{t}</H3>
                  <p className="mt-1 text-[15px] text-muted">{x}</p>
                  <MoreLink href={askUrl("aid", requestLink(settings, "aid", { type }))} className="mt-2">
                    Start
                  </MoreLink>
                </div>
              </li>
            ))}
          </ul>
        </Band>
      )}

      {cfg.steps && (
        <Band tone={tone()} id="process">
          <Heading title="How it works" />
          <ol className="mt-8 grid sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-5">
            {cfg.steps.map((s, i) => (
              <li key={s} className="border-t border-line py-5">
                <span className="text-sm font-semibold text-primary">{String(i + 1).padStart(2, "0")}</span>
                <p className="mt-1 text-[17px] font-semibold">{s}</p>
              </li>
            ))}
          </ol>
        </Band>
      )}

      {cfg.notes && (
        <Band tone={tone()} id="fit">
          <Heading title="Sizes and fitting" />
          <ul className="mt-8 grid md:grid-cols-3 md:gap-x-12">
            {cfg.notes.map(([icon, t, x]) => (
              <li key={t} className="flex gap-4 border-t border-line py-6">
                <Icon name={icon} size={24} className="mt-0.5 shrink-0 text-primary" />
                <div>
                  <H3>{t}</H3>
                  <p className="mt-1 text-[15px] text-muted">{x}</p>
                </div>
              </li>
            ))}
          </ul>
        </Band>
      )}

      {shots.length > 0 && (
        <Band tone={tone()} id="work">
          <div className="flex items-end justify-between gap-4">
            <Heading title="Recent work" />
            <MoreLink href={divisionUrl(slug, "/portfolio")}>See all</MoreLink>
          </div>
          <ul className="no-scrollbar -mx-5 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            {shots.map((w) => (
              <li key={w.id} className="w-[64vw] max-w-[300px] shrink-0 snap-start">
                <img
                  src={w.images[0]}
                  alt={w.title}
                  loading="lazy"
                  className="aspect-[4/5] w-full rounded-[20px] object-cover"
                />
                <p className="mt-2 text-[15px] font-medium">{w.title}</p>
              </li>
            ))}
          </ul>
        </Band>
      )}

      {children}

      {aid && (
        <Band tone={tone()} id="trust" inner="grid gap-6 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
          <Heading title="Properly authorised, properly recorded" />
          <div className="space-y-3 text-[17px] leading-relaxed text-muted">
            <p>
              Contributions, donations and programme spending are authorised and recorded, and reported through our
              governance process.
            </p>
            <p>
              Zulhaco Aid is a division of {c.legal} ({c.rc}). It is not a separately registered non-governmental
              organisation.
            </p>
          </div>
        </Band>
      )}

      {!aid && (
        <Band tone="dark" inner="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="!text-[clamp(1.875rem,4vw,2.5rem)] !font-bold !leading-[1.1] !tracking-[-0.035em]">
              Ready when you are.
            </h2>
            <p className="mt-3 text-[17px] leading-relaxed text-on-band/75">
              Send the details and get a written quote before any work starts.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href={quote} className={`${onBand} bg-on-band text-band`}>
              {ask.label}
            </Link>
            <Link href={mainUrl("/services")} className={`${onBand} border-2 border-on-band/30 text-on-band`}>
              Other services
            </Link>
          </div>
        </Band>
      )}
    </>
  );
}
