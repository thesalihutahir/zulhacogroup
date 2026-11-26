import Link from "next/link";
import site from "@/lib/site.json";
import { getServices, getPortfolio } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { Section, Kicker, LinkButton } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [services, work, s] = await Promise.all([getServices("prints"), getPortfolio(), getSettings()]);
  const prints = site.divisions[0], aid = site.divisions[3];
  return (
    <>
      <Section className="!pb-10 !pt-16">
        <Kicker>Zulhaco Group · Kaduna, Nigeria</Kicker>
        <h1 className="max-w-3xl">{site.company.tagline}</h1>
        <p className="mt-5 max-w-xl text-lg text-slate">Printing, multimedia, apparel and community support under one ethical standard.</p>
        <div className="mt-6 flex flex-wrap gap-3"><LinkButton href="/request-quote" cta>Request a Quote</LinkButton><LinkButton href="/divisions">Explore our divisions</LinkButton></div>
      </Section>

      <Section id="divisions">
        <Kicker>Our divisions</Kicker><h2 className="mb-6">Four divisions, one standard.</h2>
        <div className="grid gap-4 md:grid-cols-4">
          {site.divisions.map((d) => (
            <Link key={d.slug} href={`/divisions/${d.slug}`} data-division={d.slug} className="tile">
              <h3 className="mb-2">{d.name}</h3><p>{d.summary}</p><span className="mt-3 inline-block text-accent">View division →</span>
            </Link>
          ))}
        </div>
      </Section>

      <Section division="prints">
        <Kicker>Zulhaco Prints</Kicker><h2 className="mb-5">{prints.tagline}</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {services.slice(0, 6).map((x) => <li key={x.id}><Link className="block rounded-lg bg-tint p-4 text-ink no-underline" href={`/services/${x.slug}`}>{x.title}</Link></li>)}
        </ul>
        <div className="mt-6"><LinkButton href="/divisions/prints">See all Prints services</LinkButton></div>
      </Section>

      <Section>
        <Kicker>How it works</Kicker><h2 className="mb-6">From request to delivery.</h2>
        <ol className="grid gap-6 md:grid-cols-4">
          {site.steps.map((st, i) => (
            <li key={st.t} className="relative pl-12"><span className="absolute left-0 top-0 grid h-8 w-8 place-items-center rounded-full bg-ink text-mist">{i + 1}</span><h3>{st.t}</h3><p className="mt-1 text-slate">{st.d}</p></li>
          ))}
        </ol>
        <p className="mt-6 text-slate">We aim to respond to every request within {s.responseTargetMinutes} minutes during working hours.</p>
      </Section>

      {work.length > 0 && (
        <Section>
          <Kicker>Selected work</Kicker><h2 className="mb-6">Recent projects.</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {work.slice(0, 6).map((w) => (
              <div key={w.id} data-division={w.division} className="card overflow-hidden !p-0">
                {w.images?.[0] && <img src={w.images[0]} alt={w.title} className="aspect-[4/3] w-full object-cover" loading="lazy" />}
                <div className="p-4"><h3 className="text-lg">{w.title}</h3></div>
              </div>
            ))}
          </div>
          <div className="mt-6"><LinkButton href="/portfolio">View portfolio</LinkButton></div>
        </Section>
      )}

      <section className="bg-deep text-mist"><div className="wrap section">
        <Kicker><span className="text-[#A9C9D2]">Why Zulhaco</span></Kicker><h2 className="mb-4">Business grounded in Islamic principles.</h2>
        <p className="max-w-2xl text-[#A9C9D2]">Honesty, fairness, transparent pricing and fulfilment of commitments guide how we deal with customers, staff, suppliers and partners. In practice that means written quotations, confirmed specifications and honest delivery commitments.</p>
        <div className="mt-6"><LinkButton href="/about" className="!border-mist !text-mist hover:!bg-mist hover:!text-ink">About Zulhaco</LinkButton></div>
      </div></section>

      <Section division="aid">
        <div className="rounded-xl2 bg-tint p-8">
          <Kicker>Zulhaco Aid</Kicker><h2 className="mb-3">{aid.summary}</h2>
          <p className="max-w-2xl text-slate">Educational support, community development and humanitarian assistance, run as a division of {site.company.legal}.</p>
          <div className="mt-5 flex flex-wrap gap-3"><LinkButton href="/divisions/aid">Learn more</LinkButton>{s.donationsEnabled && <LinkButton href="/donate" cta>Donate</LinkButton>}</div>
        </div>
      </Section>
    </>
  );
}
