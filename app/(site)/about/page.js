import site from "@/lib/site.json";
import WorldImage from "@/components/ui/WorldImage";
import { Button, Icon } from "@/components/ui/core";
import { Band, Heading } from "@/components/site/web";
import { groupMeta } from "@/lib/seo";

export const metadata = groupMeta("/about", {
  title: "About Zulhaco Group, a Kaduna Company",
  description:
    "Our mission and values: a Kaduna company in printing, multimedia, apparel and community support, guided by Islamic business principles, honest dealing and transparent prices.",
});
const VALUES = [
  ["shield", "Integrity", "Acting honestly, keeping commitments and keeping words and actions consistent."],
  ["check", "Quality", "High standards in products, services, workmanship and customer experience."],
  ["star", "Innovation", "Improving methods and adapting responsibly to changing needs."],
  ["users", "Customer Satisfaction", "Listening to clients and delivering what we agreed."],
  ["heart", "Community Impact", "Doing business in a way that benefits people, institutions and communities."],
];
const FOUNDERS = [
  ["Abdulrahman Ibrahim Ibrahim", "Co-Founder and Chief Executive Officer"],
  ["Salihu Dahiru Ishaq", "Co-Founder and Chief Financial Officer"],
];

/** About (23 Dec 2026 website look): open sections, no cards. */
export default function About() {
  const c = site.company;
  return (
    <>
      <Band className="!pb-10 !pt-10 sm:!pt-14" inner="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
        <div>
          <Heading
            as="h1"
            title="About Zulhaco"
            lead="We help businesses, organisations and individuals present themselves professionally."
          />
          <div className="mt-6 grid gap-4 text-[17px] leading-relaxed text-muted">
            <p>
              Zulhaco Group operates through {c.legal}, a Nigerian company based in Kaduna State. Our four divisions are
              Zulhaco Prints, Zulhaco Multimedia, Zulhaco Apparel and Zulhaco Aid. Together they cover printing and
              branding, photography and video, clothing and uniforms, and support for communities.
            </p>
            <p>
              We place particular importance on understanding what each customer needs, agreeing on clear specifications
              and delivering work that meets the agreed standard. That is the same in every division.
            </p>
            <p>
              Customers send their requests on our website, then accept the quotation, pay and follow each job live from
              one account. Our staff run every order, payment and record on a management system we built ourselves.
            </p>
          </div>
        </div>
        <WorldImage
          name="group-about"
          alt=""
          ratio="aspect-[16/11]"
          priority
          className="rounded-[20px]"
          sizes="(min-width: 1024px) 45vw, 100vw"
        />
      </Band>

      <Band tone="dark" inner="grid gap-10 lg:grid-cols-2 lg:gap-16">
        <div>
          <p className="text-sm font-semibold text-on-band/70">Vision</p>
          <p className="mt-2 text-[clamp(1.375rem,2.6vw,1.75rem)] font-semibold leading-snug tracking-[-0.02em]">
            To become a leading conglomerate recognised for its ethical practices, quality services and positive
            societal impact.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-on-band/70">Mission</p>
          <p className="mt-2 text-[17px] leading-relaxed text-on-band/85">
            To build and nurture a business that delivers top-notch products and services while contributing to the
            growth of other businesses and positively impacting society through adherence to Islamic principles.
          </p>
        </div>
      </Band>

      <Band id="values">
        <Heading title="What we stand for" />
        <ul className="mt-8 grid sm:grid-cols-2 sm:gap-x-12 lg:grid-cols-3">
          {VALUES.map(([icon, t, d]) => (
            <li key={t} className="flex gap-4 border-t border-line py-6">
              <Icon name={icon} size={24} className="mt-0.5 shrink-0 text-primary" />
              <div>
                <h3 className="!text-[17px] !font-semibold !tracking-[-0.01em]">{t}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-muted">{d}</p>
              </div>
            </li>
          ))}
        </ul>
      </Band>

      <Band tone="alt" inner="grid gap-8 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
        <Heading title="Islamic business principles, in practice" />
        <p className="text-[17px] leading-relaxed text-muted">
          We aim to be honest in what we represent, fair in our agreements, transparent in pricing and faithful to our
          commitments, with customers, employees, suppliers, partners and beneficiaries alike. We avoid deceptive or
          exploitative practices.
        </p>
      </Band>

      <Band id="leadership">
        <Heading title="The founders" />
        <ul className="mt-8 grid sm:grid-cols-2 sm:gap-x-12">
          {FOUNDERS.map(([n, r]) => (
            <li key={n} className="flex items-center gap-4 border-t border-line py-6">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary text-lg font-semibold text-on-primary">
                {n
                  .split(" ")
                  .map((x) => x[0])
                  .slice(0, 2)
                  .join("")}
              </span>
              <div>
                <p className="text-[17px] font-semibold">{n}</p>
                <p className="text-[15px] text-muted">{r}</p>
              </div>
            </li>
          ))}
        </ul>
      </Band>

      <Band tone="alt" id="company">
        <Heading title="Company information" />
        <dl className="mt-8 divide-y divide-line border-y border-line">
          {[
            ["Registered name", c.legal],
            ["Registration", `${c.rc} (Corporate Affairs Commission, Nigeria)`],
            ["Incorporated", c.incorporated],
            ["Legal form", "Private company limited by shares"],
            ["Also registered with", "SMEDAN"],
            ["Registered address", c.address],
          ].map(([k, v]) => (
            <div key={k} className="grid gap-0.5 py-4 sm:grid-cols-[240px_1fr]">
              <dt className="text-[15px] text-muted">{k}</dt>
              <dd className="text-[15px] font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </Band>

      <Band inner="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <Heading title="Let’s work together." />
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button href="/services" size="lg" icon="grid">
            Explore our services
          </Button>
          <Button href="/request-quote" size="lg" variant="outline">
            Request a quote
          </Button>
        </div>
      </Band>
    </>
  );
}
