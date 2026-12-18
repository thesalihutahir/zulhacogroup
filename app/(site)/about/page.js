import site from "@/lib/site.json";
import WorldImage from "@/components/ui/WorldImage";
import { Button, Icon } from "@/components/ui/core";
import { Block, SectionHeading } from "@/components/site/parts";

export const metadata = {
  title: "About",
  description: "About Zulhaco Group: our story, mission, values and the principles that guide our business.",
};
const VALUES = [
  ["shield", "Integrity", "Acting honestly, keeping commitments and keeping words and actions consistent."],
  ["check", "Quality", "High standards in products, services, workmanship and customer experience."],
  ["star", "Innovation", "Improving methods and adapting responsibly to changing needs."],
  ["users", "Customer Satisfaction", "Listening to clients and delivering what we agreed."],
  ["heart", "Community Impact", "Doing business in a way that benefits people, institutions and communities."],
];

export default function About() {
  const c = site.company;
  return (
    <>
      <section className="relative isolate overflow-hidden bg-deep text-white">
        <WorldImage name="group-about" alt="" ratio="absolute inset-0 -z-20 h-full" priority />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-deep via-deep/60 to-deep/30" aria-hidden="true" />
        <div className="wrap pb-14 pt-32 sm:pb-20 sm:pt-40">
          <p className="hero-in hero-in-1 mb-4 text-[13px] uppercase tracking-[0.22em] text-white/80">About</p>
          <h1 className="hero-in hero-in-2 max-w-3xl">A Nigerian group built on ethics and craft.</h1>
          <p className="hero-in hero-in-3 mt-5 max-w-xl text-lg text-white/85">
            Zulhaco Group operates through {c.legal}, bringing together printing, multimedia, apparel and
            community-impact divisions.
          </p>
        </div>
      </section>

      <Block id="story">
        <div className="grid gap-10 md:grid-cols-2">
          <SectionHeading kicker="Our story" title="From idea to company." className="!mb-0" />
          <p className="reveal text-lg text-muted">
            Zulhaco began in late 2023, when its founders started developing the business concept. It was incorporated
            as {c.legal} on {c.incorporated}, and is structured around four complementary divisions that share one
            standard of professional and ethical conduct.
          </p>
        </div>
      </Block>

      <Block className="!pt-0">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="reveal rounded-3xl bg-tint p-8">
            <p className="text-lg">
              To build and nurture a business that delivers top-notch products and services while contributing to the
              growth of other businesses and positively impacting society through adherence to Islamic principles.
            </p>
          </div>
          <div className="reveal reveal-d1 rounded-3xl bg-band p-8 text-on-band">
            <p className="text-lg">
              To become a leading conglomerate recognised for its ethical practices, quality services and positive
              societal impact.
            </p>
          </div>
        </div>
      </Block>

      <Block>
        <SectionHeading kicker="Values" title="What we stand for." />
        <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {VALUES.map(([icon, t, d], i) => (
            <div key={t} className={`reveal reveal-d${(i % 3) + 1}`}>
              <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-tint text-link">
                <Icon name={icon} size={22} />
              </span>
              <h3 className="mb-1.5">{t}</h3>
              <p className="text-muted">{d}</p>
            </div>
          ))}
        </div>
      </Block>

      <Block className="!pt-0">
        <div className="reveal grid items-center gap-8 rounded-3xl bg-panel/60 p-8 sm:p-12 md:grid-cols-2">
          <div>
            <h2 className="mb-4">Islamic business principles, in practice.</h2>
          </div>
          <p className="text-muted">
            We aim to be honest in what we represent, fair in our agreements, transparent in pricing and faithful to our
            commitments, with customers, employees, suppliers, partners and beneficiaries alike. We avoid deceptive or
            exploitative practices.
          </p>
        </div>
      </Block>

      <Block id="leadership">
        <SectionHeading kicker="Leadership" title="The founders." />
        <div className="grid gap-4 md:grid-cols-2">
          {[
            ["Abdulrahman Ibrahim Ibrahim", "Co-Founder and Chief Executive Officer"],
            ["Salihu Tahir", "Co-Founder and Chief Financial Officer"],
          ].map(([n, r], i) => (
            <div
              key={n}
              className={`reveal reveal-d${i + 1} flex items-center gap-5 rounded-3xl bg-card p-6 shadow-sm ring-1 ring-line`}
            >
              <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-primary text-xl text-on-primary">
                {n
                  .split(" ")
                  .map((x) => x[0])
                  .slice(0, 2)
                  .join("")}
              </span>
              <div>
                <h3>{n}</h3>
                <p className="text-muted">{r}</p>
              </div>
            </div>
          ))}
        </div>
      </Block>

      <Block id="company" className="!pt-0">
        <SectionHeading kicker="Company information" title="The details." />
        <dl className="reveal grid max-w-3xl gap-px overflow-hidden rounded-3xl bg-line ring-1 ring-line">
          {[
            ["Registered name", c.legal],
            ["Registration", `${c.rc} (Corporate Affairs Commission, Nigeria)`],
            ["Incorporated", c.incorporated],
            ["Legal form", "Private company limited by shares"],
            ["Also registered with", "SMEDAN"],
            ["Registered address", c.address],
          ].map(([k, v]) => (
            <div key={k} className="grid gap-1 bg-card px-5 py-4 sm:grid-cols-[200px_1fr]">
              <dt className="text-muted">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Block>

      <Block className="!pt-0">
        <div className="reveal flex flex-col items-start justify-between gap-6 rounded-3xl bg-band p-8 text-on-band sm:flex-row sm:items-center sm:p-12">
          <h2 className="max-w-md">Let’s work together.</h2>
          <Button href="/request-quote" icon="arrow" className="!border-on-band !bg-on-band !text-band">
            Request a Quote
          </Button>
        </div>
      </Block>
    </>
  );
}
