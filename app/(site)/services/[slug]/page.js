import { notFound } from "next/navigation";
import { getServices, getService, getDivision } from "@/lib/content";
import { Section, Kicker, LinkButton } from "@/components/ui";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }) {
  const s = await getService((await params).slug);
  return s ? { title: s.title, description: s.summary || undefined } : {};
}
export default async function ServicePage({ params }) {
  const { slug } = await params;
  const s = await getService(slug);
  if (!s) notFound();
  const d = getDivision(s.division);
  const related = (await getServices(s.division)).filter((x) => x.slug !== slug).slice(0, 4);
  return (
    <div data-division={s.division}>
      <Section>
        <Kicker>{d?.name}</Kicker><h1 className="mb-4">{s.title}</h1>
        {s.summary && <p className="max-w-xl text-lg text-slate">{s.summary}</p>}
        {s.body && <div className="mt-6 max-w-2xl space-y-4">{s.body.split(/\n\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>}
        {s.images?.length > 0 && <div className="mt-8 grid gap-4 md:grid-cols-2">{s.images.map((u) => <img key={u} src={u} alt={s.title} className="w-full rounded-xl2 object-cover" loading="lazy" />)}</div>}
        <div className="mt-8"><LinkButton href={`/request-quote?division=${s.division}&service=${s.slug}`} cta>Request a quote for this</LinkButton></div>
      </Section>
      {related.length > 0 && <Section className="!pt-0"><Kicker>Related services</Kicker><ul className="grid gap-2 md:grid-cols-2">{related.map((r) => <li key={r.id}><a className="block rounded-lg bg-tint p-4 text-ink no-underline" href={`/services/${r.slug}`}>{r.title}</a></li>)}</ul></Section>}
    </div>
  );
}
