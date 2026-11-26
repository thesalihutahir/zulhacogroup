import { getPortfolio, divisions } from "@/lib/content";
import { Section, Kicker, Empty } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Portfolio", description: "Selected work from Zulhaco Group's divisions." };
export default async function Portfolio() {
  const work = await getPortfolio();
  return (
    <Section><Kicker>Portfolio</Kicker><h1 className="mb-8">Our work.</h1>
      {work.length ? (
        <div className="grid gap-4 md:grid-cols-3">{work.map((w) => (
          <div key={w.id} data-division={w.division} className="card overflow-hidden !p-0 border-t-[6px] border-accent">
            {w.images?.[0] && <img src={w.images[0]} alt={w.title} className="aspect-[4/3] w-full object-cover" loading="lazy" />}
            <div className="p-4"><p className="kicker !mb-1">{divisions.find((d) => d.slug === w.division)?.name}</p><h3 className="text-lg">{w.title}</h3>{w.description && <p className="mt-1 text-slate">{w.description}</p>}</div>
          </div>))}</div>
      ) : <Empty>Our portfolio is being prepared. Check back soon.</Empty>}
    </Section>
  );
}
