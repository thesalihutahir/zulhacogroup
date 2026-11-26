import Link from "next/link";
import { notFound } from "next/navigation";
import site from "@/lib/site.json";
import { getDivision, getServices, getPortfolio } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { Section, Kicker, LinkButton, Empty } from "@/components/ui";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }) {
  const d = getDivision((await params).slug);
  return d ? { title: d.name, description: d.summary } : {};
}

export default async function Division({ params }) {
  const { slug } = await params;
  const d = getDivision(slug);
  if (!d) notFound();
  const [services, work, s] = await Promise.all([getServices(slug), getPortfolio(slug), getSettings()]);
  return (
    <div data-division={slug}>
      <Section className="!pb-8">
        <img src={`/brand/logo-${slug}.svg`} alt={d.name} className="mb-6 h-24 w-auto" />
        <h1 className="mb-3">{d.name}</h1>
        {d.tagline && <p className="mb-3 text-xl text-accent">{d.tagline}</p>}
        <p className="max-w-xl text-lg text-slate">{d.summary}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <LinkButton href={`/request-quote?division=${slug}`} cta>{slug === "aid" ? "Partner or get in touch" : "Request a Quote"}</LinkButton>
          {slug === "aid" && s.donationsEnabled && <LinkButton href="/donate" cta>Donate</LinkButton>}
        </div>
      </Section>
      <Section className="!pt-6"><Kicker>Services</Kicker>
        <div className="grid gap-3 md:grid-cols-2">
          {services.map((x) => (
            <Link key={x.id} href={`/services/${x.slug}`} className="block rounded-xl2 border-t-[6px] border-accent bg-tint p-5 text-ink no-underline">
              <h3>{x.title}</h3>{x.summary && <p className="mt-1 text-slate">{x.summary}</p>}
            </Link>
          ))}
        </div></Section>
      {slug === "aid" && <Section className="!pt-0"><p className="max-w-2xl text-slate">Zulhaco Aid is a division of {site.company.legal}. It is not a separately registered non-governmental organisation.</p></Section>}
      <Section><Kicker>Portfolio</Kicker>
        {work.length ? (
          <div className="grid gap-4 md:grid-cols-3">{work.map((w) => <div key={w.id} className="card overflow-hidden !p-0">{w.images?.[0] && <img src={w.images[0]} alt={w.title} className="aspect-[4/3] w-full object-cover" loading="lazy" />}<div className="p-4"><h3 className="text-lg">{w.title}</h3>{w.description && <p className="mt-1 text-slate">{w.description}</p>}</div></div>)}</div>
        ) : <Empty>Portfolio items will appear here soon.</Empty>}
      </Section>
    </div>
  );
}
