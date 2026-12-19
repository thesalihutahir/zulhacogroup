import site from "@/lib/site.json";
import WorldImage from "@/components/ui/WorldImage";
import { Button } from "@/components/ui/core";
import { PageHeader, HeroCard, Section, IconCircle, RowList, Row } from "@/components/ui/app";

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
  const card = "rounded-card bg-card p-5 shadow-sm sm:p-6";
  return (
    <div className="wrap pb-10 pt-4">
      <PageHeader title="About Zulhaco" sub="A Nigerian group built on ethics and craft." />
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section id="story" className="overflow-hidden rounded-card bg-card shadow-sm">
          <WorldImage
            name="group-about"
            alt=""
            ratio="aspect-[16/9]"
            priority
            sizes="(min-width: 1024px) 55vw, 100vw"
          />
          <div className="p-5 sm:p-6">
            <h2 className="mb-2 !text-lg !font-semibold">Our story</h2>
            <p className="text-muted">
              Zulhaco Group operates through {c.legal}, bringing together printing, multimedia, apparel and
              community-impact divisions.
            </p>
            <p className="mt-3 text-muted">
              Zulhaco began in late 2023, when its founders started developing the business concept. It was
              incorporated as {c.legal} on {c.incorporated}, and is structured around four complementary divisions that
              share one standard of professional and ethical conduct.
            </p>
          </div>
        </section>
        <div className="grid content-start gap-4">
          <HeroCard>
            <p className="mb-1 text-sm font-medium text-on-band/75">Vision</p>
            <p className="text-lg">
              To become a leading conglomerate recognised for its ethical practices, quality services and positive
              societal impact.
            </p>
          </HeroCard>
          <section className={card}>
            <p className="mb-1 text-sm font-medium text-muted">Mission</p>
            <p>
              To build and nurture a business that delivers top-notch products and services while contributing to the
              growth of other businesses and positively impacting society through adherence to Islamic principles.
            </p>
          </section>
        </div>
      </div>

      <Section title="What we stand for" className="mt-8">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {VALUES.map(([icon, t, d]) => (
            <li key={t} className="flex gap-3 rounded-row bg-card p-4 shadow-sm">
              <IconCircle icon={icon} size={40} />
              <div className="min-w-0">
                <h3 className="!text-base !font-semibold">{t}</h3>
                <p className="text-[15px] text-muted">{d}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <section className={`${card} mt-8`}>
        <h2 className="mb-2 !text-lg !font-semibold">Islamic business principles, in practice</h2>
        <p className="text-muted">
          We aim to be honest in what we represent, fair in our agreements, transparent in pricing and faithful to our
          commitments, with customers, employees, suppliers, partners and beneficiaries alike. We avoid deceptive or
          exploitative practices.
        </p>
      </section>

      <Section title="The founders" id="leadership" className="mt-8">
        <RowList className="sm:grid-cols-2">
          {[
            ["Abdulrahman Ibrahim Ibrahim", "Co-Founder and Chief Executive Officer"],
            ["Salihu Tahir", "Co-Founder and Chief Financial Officer"],
          ].map(([n, r]) => (
            <Row
              key={n}
              lead={
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary font-medium text-on-primary">
                  {n
                    .split(" ")
                    .map((x) => x[0])
                    .slice(0, 2)
                    .join("")}
                </span>
              }
              title={n}
              sub={r}
            />
          ))}
        </RowList>
      </Section>

      <Section title="Company information" id="company" className="mt-8">
        <dl className="divide-y divide-line rounded-card bg-card px-5 shadow-sm">
          {[
            ["Registered name", c.legal],
            ["Registration", `${c.rc} (Corporate Affairs Commission, Nigeria)`],
            ["Incorporated", c.incorporated],
            ["Legal form", "Private company limited by shares"],
            ["Also registered with", "SMEDAN"],
            ["Registered address", c.address],
          ].map(([k, v]) => (
            <div key={k} className="grid gap-0.5 py-3.5 sm:grid-cols-[200px_1fr]">
              <dt className="text-sm text-muted">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <div className={`${card} mt-8 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center`}>
        <p className="font-medium">Let’s work together.</p>
        <Button href="/request-quote" icon="arrow">
          Request a quote
        </Button>
      </div>
    </div>
  );
}
