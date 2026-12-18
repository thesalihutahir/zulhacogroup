import Link from "next/link";
import site from "@/lib/site.json";
import WorldImage from "@/components/ui/WorldImage";
import { Icon, Button } from "@/components/ui/core";
import { Block, SectionHeading, HERO_IMAGE } from "@/components/site/parts";

export const metadata = {
  title: "Our divisions",
  description: "Zulhaco Prints, Multimedia, Apparel and Aid: four divisions under one standard.",
};
export default function Divisions() {
  return (
    <>
      <Block className="!pb-8">
        <SectionHeading
          as="h1"
          title="Four worlds. One standard."
          lead="Each division has its own character and specialists. All of them share the same commitment to honest work."
          className="!mb-0"
        />
      </Block>
      {site.divisions.map((d, i) => (
        <section key={d.slug} data-world={d.slug} className="bg-band text-on-band">
          <Link href={`/divisions/${d.slug}`} className="group grid text-on-band no-underline md:grid-cols-2">
            <div className={`overflow-hidden ${i % 2 ? "md:order-2" : ""}`}>
              <WorldImage
                name={HERO_IMAGE[d.slug]}
                alt=""
                ratio="aspect-[16/10] md:aspect-auto md:h-full"
                className="img-zoom md:min-h-[400px]"
                sizes="(min-width: 768px) 50vw, 100vw"
              />
            </div>
            <div className="flex flex-col justify-center gap-4 px-5 py-10 sm:px-10 lg:px-16">
              <h2 className="!text-[clamp(2rem,5vw,3.25rem)] !font-bold">{d.name}</h2>
              {d.tagline && <p className="text-lg font-medium text-on-band/85">{d.tagline}</p>}
              <p className="max-w-md text-on-band/75">{d.summary}</p>
              <ul className="grid gap-1.5 text-sm text-on-band/85">
                {d.services.slice(0, 4).map((s) => (
                  <li key={s} className="flex items-center gap-2">
                    <Icon name="check" size={16} />
                    {s}
                  </li>
                ))}
              </ul>
              <span className="mt-2 inline-flex items-center gap-2 font-semibold">
                Enter {d.name.replace("Zulhaco ", "")}
                <Icon name="arrow" size={18} className="transition-transform duration-300 group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        </section>
      ))}
      <Block>
        <div className="reveal flex flex-col items-start justify-between gap-5 border-y border-line py-8 sm:flex-row sm:items-center">
          <h3 className="text-2xl">Not sure which division you need?</h3>
          <Button href="/contact" variant="outline">
            Talk to us
          </Button>
        </div>
      </Block>
    </>
  );
}
