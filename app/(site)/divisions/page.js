import Link from "next/link";
import site from "@/lib/site.json";
import WorldImage from "@/components/ui/WorldImage";
import { Icon, Button } from "@/components/ui/core";
import { HERO_IMAGE } from "@/components/site/parts";
import { PageHeader } from "@/components/ui/app";

export const metadata = {
  title: "Our divisions",
  description: "Zulhaco Prints, Multimedia, Apparel and Aid: four divisions under one standard.",
};
export default function Divisions() {
  return (
    <div className="wrap pb-10 pt-4">
      <PageHeader title="Our divisions" sub="Four divisions, one standard of honest work." />
      <ul className="grid gap-4 sm:grid-cols-2">
        {site.divisions.map((d) => (
          <li key={d.slug} data-world={d.slug}>
            <Link
              href={`/divisions/${d.slug}`}
              className="group block h-full overflow-hidden rounded-card bg-card text-fg no-underline shadow-sm transition-transform active:scale-[.99]"
            >
              <WorldImage
                name={HERO_IMAGE[d.slug]}
                alt=""
                ratio="aspect-[16/9]"
                sizes="(min-width: 640px) 50vw, 100vw"
              />
              <div className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="!text-lg !font-semibold">{d.name}</h2>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-band text-on-band">
                    <Icon name="right" size={18} />
                  </span>
                </div>
                {d.tagline && <p className="mt-0.5 text-sm font-medium text-primary">{d.tagline}</p>}
                <p className="mt-2 text-[15px] text-muted">{d.summary}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-card bg-card p-5 shadow-sm sm:flex-row sm:items-center">
        <p className="font-medium">Not sure which division you need?</p>
        <Button href="/contact" variant="outline">
          Talk to us
        </Button>
      </div>
    </div>
  );
}
