import Link from "next/link";
import site from "@/lib/site.json";
import { Section, Kicker } from "@/components/ui";

export const metadata = { title: "Our divisions", description: "Zulhaco Prints, Multimedia, Apparel and Aid: four divisions under one standard." };
export default function Divisions() {
  return (
    <Section><Kicker>Our divisions</Kicker><h1 className="mb-8">Four divisions, one standard.</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {site.divisions.map((d) => (
          <Link key={d.slug} href={`/divisions/${d.slug}`} data-division={d.slug} className="tile">
            <img src={`/brand/logo-${d.slug}.svg`} alt="" className="mb-4 h-16 w-auto" /><h2 className="mb-2 !text-2xl">{d.name}</h2><p>{d.summary}</p>
            <ul className="mt-3 list-disc pl-5 text-slate">{d.services.slice(0, 3).map((s) => <li key={s}>{s}</li>)}</ul>
          </Link>
        ))}
      </div></Section>
  );
}
