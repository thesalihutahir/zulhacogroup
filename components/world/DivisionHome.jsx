import Link from "next/link";
import site from "@/lib/site.json";
import { Icon } from "@/components/ui/core";
import { HeroCard, Section, Row, RowList, IconCircle } from "@/components/ui/app";
import WorldLogo from "@/components/shell/WorldLogo";
import HomeActions from "@/components/site/HomeActions";
import { FORM_FIELDS } from "@/lib/forms";
import { serviceImage, imageSrc } from "@/lib/images";
import { waLink } from "@/lib/format";

/* One app template for every division (approved redesign). The division's colour world recolours all of it. */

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
    className="h-14 w-14 shrink-0 rounded-xl object-cover"
  />
);

export default function DivisionHome({ d, services = [], work = [], settings = {}, children }) {
  const slug = d.slug;
  const cfg = CONFIG[slug] || {};
  const quote = `/request-quote?division=${slug}`;
  const chipField = cfg.chip && FORM_FIELDS[slug]?.find((x) => x.key === cfg.chip);
  const chips = chipField ? chipField.options.filter((o) => o !== "Other") : [];
  const aid = slug === "aid";
  const shots = work.filter((w) => w.images?.[0]).slice(0, 8);
  const c = site.company;

  return (
    <div className="wrap pb-10 pt-2 lg:pt-4">
      <HeroCard className="relative overflow-hidden !p-7 sm:!p-10">
        <WorldLogo world={slug} className="h-12 sm:h-14" label="" />
        {/* Taglines only where the founders approved one; otherwise the division's name leads. */}
        {(d.tagline || cfg.headline) && <p className="mt-5 text-sm font-medium text-on-band/70">{d.name}</p>}
        <h1
          className={`max-w-2xl !text-[clamp(2rem,6.5vw,3.5rem)] !leading-[1.02] !tracking-[-0.03em] ${d.tagline || cfg.headline ? "mt-1" : "mt-5"}`}
        >
          {d.tagline || cfg.headline || d.name}
        </h1>
        <p className="mt-3 max-w-lg text-[17px] text-on-band/80">{d.summary}</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          {aid ? (
            <>
              {settings.donationsEnabled && (
                <Link
                  href="/donate"
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-on-band px-7 font-semibold text-band no-underline"
                >
                  <Icon name="heart" size={20} />
                  Donate
                </Link>
              )}
              <Link
                href="/request-quote?division=aid&type=Partnership"
                className={`inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full px-7 font-semibold no-underline ${settings.donationsEnabled ? "border-2 border-on-band/30 text-on-band" : "bg-on-band text-band"}`}
              >
                Get involved
              </Link>
            </>
          ) : (
            <Link
              href={quote}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-on-band px-7 font-semibold text-band no-underline"
            >
              <Icon name="plus" size={20} />
              Request a quote
            </Link>
          )}
        </div>
      </HeroCard>

      {!aid && (
        <div className="mt-3">
          <HomeActions
            division={slug}
            quoteHref={quote}
            trackHref={`/track?division=${slug}`}
            whatsapp={waLink(settings.whatsapp, `Hello ${d.name}, I'd like to make an enquiry.`)}
          />
        </div>
      )}

      {chips.length > 0 && (
        <Section title={cfg.ask} id="start">
          <ul className="flex flex-wrap gap-2">
            {chips.map((p) => (
              <li key={p}>
                <Link
                  href={`${quote}&${cfg.chip === "product" ? "product" : cfg.chip}=${encodeURIComponent(p)}`}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-card px-4 text-[15px] text-fg no-underline shadow-sm transition-shadow hover:shadow-md"
                >
                  {p}
                  <Icon name="arrow" size={14} className="text-link" />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {aid ? (
        <Section title="Where we put our effort" id="services">
          <ul className="grid gap-3 sm:grid-cols-2">
            {cfg.focus.map(([icon, t, x]) => (
              <li key={t} className="flex gap-4 rounded-card bg-card p-4 shadow-sm sm:p-5">
                <IconCircle icon={icon} />
                <div>
                  <h3 className="!text-[17px] !font-semibold">{t}</h3>
                  <p className="mt-1 text-[15px] text-muted">{x}</p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : (
        services.length > 0 && (
          <Section title="Services" id="services">
            <RowList className="sm:grid-cols-2" label={`${d.name} services`}>
              {services.map((s, i) => (
                <Row
                  key={s.id}
                  href={`/services/${s.slug}`}
                  lead={<Thumb s={s} slug={slug} i={i} />}
                  title={s.title}
                  sub={s.summary || "Request a quote"}
                />
              ))}
            </RowList>
          </Section>
        )
      )}

      {aid && (
        <Section title="Join the work" id="help">
          <RowList className="md:grid-cols-3">
            {cfg.ways.map(([type, t, x, icon]) => (
              <Row
                key={t}
                href={`/request-quote?division=aid&type=${encodeURIComponent(type)}`}
                icon={icon}
                title={t}
                sub={x}
              />
            ))}
          </RowList>
        </Section>
      )}

      {cfg.steps && (
        <Section title="How it works" id="process">
          <ol className="grid gap-2 rounded-card bg-card p-4 shadow-sm sm:p-5 md:grid-cols-5 md:gap-4">
            {cfg.steps.map((s, i) => (
              <li key={s} className="flex items-center gap-3 md:flex-col md:items-start">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tint text-sm font-semibold text-link">
                  {i + 1}
                </span>
                <span className="text-[15px]">{s}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {cfg.notes && (
        <Section title="Sizes and fitting" id="fit">
          <ul className="grid gap-3 md:grid-cols-3">
            {cfg.notes.map(([icon, t, x]) => (
              <li key={t} className="flex gap-4 rounded-card bg-card p-4 shadow-sm md:block md:p-5">
                <IconCircle icon={icon} />
                <div>
                  <h3 className="!text-[17px] !font-semibold md:mt-4">{t}</h3>
                  <p className="mt-1 text-[15px] text-muted">{x}</p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {shots.length > 0 && (
        <Section title="Recent work" action={{ href: `/portfolio?division=${slug}`, label: "See all" }} id="work">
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

      {children}

      {aid && (
        <Section title="Properly authorised, properly recorded" id="trust">
          <div className="space-y-3 rounded-card bg-card p-5 text-[15px] text-muted shadow-sm">
            <p>
              Contributions, donations and programme spending are authorised and recorded, and reported through our
              governance process.
            </p>
            <p>
              Zulhaco Aid is a division of {c.legal} ({c.rc}). It is not a separately registered non-governmental
              organisation.
            </p>
          </div>
        </Section>
      )}
    </div>
  );
}
