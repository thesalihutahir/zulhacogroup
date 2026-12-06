import Link from "next/link";
import site from "@/lib/site.json";
import WorldImage from "@/components/ui/WorldImage";
import { Icon, Button } from "@/components/ui/core";
import { Block, SectionHeading, HERO_IMAGE } from "@/components/site/parts";

export const metadata = { title: "Our divisions", description: "Zulhaco Prints, Multimedia, Apparel and Aid: four divisions under one standard." };
export default function Divisions() {
  return (
    <>
      <Block className="!pb-6"><SectionHeading kicker="Our divisions" title="Four worlds. One standard." lead="Each division has its own character and specialists. All of them share the same commitment to honest work." className="!mb-0" /></Block>
      <div className="space-y-6 pb-16 sm:space-y-10">
        {site.divisions.map((d, i) => (
          <section key={d.slug} data-world={d.slug} className="wrap">
            <Link href={`/divisions/${d.slug}`} className="group reveal grid overflow-hidden rounded-3xl bg-card text-fg no-underline shadow-md ring-1 ring-line md:grid-cols-2">
              <div className={`relative overflow-hidden ${i % 2 ? "md:order-2" : ""}`}><WorldImage name={HERO_IMAGE[d.slug]} alt="" ratio="aspect-[4/3] md:aspect-auto md:h-full" className="img-zoom md:min-h-[360px]" /></div>
              <div className="flex flex-col justify-center gap-4 p-6 sm:p-10">
                <p className="kicker !mb-0">0{i + 1}</p><h2>{d.name}</h2>{d.tagline && <p className="text-link">{d.tagline}</p>}<p className="text-muted">{d.summary}</p>
                <ul className="grid gap-1.5 text-sm">{d.services.slice(0, 4).map((s) => <li key={s} className="flex items-center gap-2"><Icon name="check" size={16} className="text-link" />{s}</li>)}</ul>
                <span className="mt-2 inline-flex items-center gap-2 text-link">Enter {d.name.replace("Zulhaco ", "")}<Icon name="arrow" size={18} className="transition-transform duration-300 group-hover:translate-x-1" /></span>
              </div>
            </Link>
          </section>))}
      </div>
      <Block className="!pt-0"><div className="reveal flex flex-col items-start justify-between gap-5 rounded-3xl bg-panel/60 p-8 sm:flex-row sm:items-center"><h3 className="text-2xl">Not sure which division you need?</h3><Button href="/contact" variant="outline">Talk to us</Button></div></Block>
    </>
  );
}
