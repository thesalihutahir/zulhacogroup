import Link from "next/link";
import site from "@/lib/site.json";
import { Button, Icon } from "@/components/ui/core";
import WorldImage from "@/components/ui/WorldImage";

const FOCUS = [
  ["book", "Educational support", "Support for learning-related initiatives and beneficial educational activities."],
  ["users", "Community development", "Initiatives that respond to identified local needs."],
  ["heart", "Humanitarian assistance", "Support for individuals and communities facing hardship."],
  ["globe", "Charitable initiatives", "Donations, outreach and community assistance programmes."],
];
const WAYS = [
  ["Partnership", "Partner with us", "Work with us to reach more people."],
  ["Propose an initiative", "Propose an initiative", "Tell us about a need we could help with."],
  ["Volunteer", "Volunteer", "Offer your time and skills."],
];

export default function AidHome({ d, settings }) {
  const c = site.company;
  return (
    <>
      <section className="section">
        <div className="wrap">
          <div className="hero-in hero-in-1 overflow-hidden rounded-[var(--r-card)] bg-tint">
            <div className="grid items-center gap-8 p-6 sm:p-10 md:grid-cols-2 lg:p-14">
              <div>
                <h1 className="mb-4 !text-[clamp(2.3rem,7vw,4rem)]">Education. Community. Care.</h1>
                <p className="mb-8 max-w-md text-lg text-muted">{d.summary}</p>
                <div className="flex flex-col gap-3 sm:flex-row">
                  {settings.donationsEnabled && (
                    <Button href="/donate" size="lg" icon="heart" className="!rounded-[var(--r-btn)]">
                      Donate
                    </Button>
                  )}
                  <Button
                    href="/request-quote?division=aid&type=Partnership"
                    size="lg"
                    variant={settings.donationsEnabled ? "outline" : "primary"}
                    className="!rounded-[var(--r-btn)]"
                  >
                    Get involved
                  </Button>
                </div>
              </div>
              <WorldImage
                name="aid-hero"
                alt=""
                ratio="aspect-[4/3]"
                className="rounded-[var(--r-card)]"
                priority
                sizes="(min-width: 768px) 50vw, 100vw"
              />
            </div>
          </div>
        </div>
      </section>

      <section id="focus" className="section">
        <div className="wrap">
          <div className="reveal mb-10 max-w-2xl">
            <h2>Where we put our effort.</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {FOCUS.map(([icon, t, x], i) => (
              <div
                key={t}
                className={`reveal reveal-d${(i % 2) + 1} flex items-start gap-5 rounded-[var(--r-card)] bg-card p-6 shadow-sm ring-1 ring-line`}
              >
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-tint text-link">
                  <Icon name={icon} size={26} />
                </span>
                <div>
                  <h3 className="mb-1">{t}</h3>
                  <p className="text-muted">{x}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="help" className="section !pt-4">
        <div className="wrap">
          <div className="reveal mb-8 max-w-2xl">
            <h2>Join the work.</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {settings.donationsEnabled && (
              <Link
                href="/donate"
                className="reveal group flex flex-col gap-2 rounded-[var(--r-card)] bg-primary p-6 text-on-primary no-underline transition hover:-translate-y-1 hover:shadow-md"
              >
                <Icon name="heart" size={26} />
                <h3>Donate</h3>
                <p className="text-on-primary/85">Give securely online.</p>
                <span className="mt-auto inline-flex items-center gap-2 pt-3">
                  Give now <Icon name="arrow" size={16} className="transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            )}
            {WAYS.map(([type, t, x], i) => (
              <Link
                key={t}
                href={`/request-quote?division=aid&type=${encodeURIComponent(type)}`}
                className={`reveal reveal-d${i + 1} group flex flex-col gap-2 rounded-[var(--r-card)] bg-card p-6 no-underline shadow-sm ring-1 ring-line transition hover:-translate-y-1 hover:shadow-md`}
              >
                <h3>{t}</h3>
                <p className="text-muted">{x}</p>
                <span className="mt-auto inline-flex items-center gap-2 pt-3 text-link">
                  Get in touch{" "}
                  <Icon name="arrow" size={16} className="transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="trust" className="section">
        <div className="wrap">
          <div className="reveal grid gap-6 rounded-[var(--r-card)] bg-band p-8 text-on-band md:grid-cols-2 sm:p-12">
            <div>
              <h2>Properly authorised. Properly recorded.</h2>
            </div>
            <div className="space-y-4 text-on-band/80">
              <p>
                Contributions, donations and programme spending are authorised and recorded, and reported through our
                governance process.
              </p>
              <p>
                Zulhaco Aid is a division of {c.legal} ({c.rc}). It is not a separately registered non-governmental
                organisation.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
