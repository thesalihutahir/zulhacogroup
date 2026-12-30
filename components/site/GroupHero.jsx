import Link from "next/link";
import { Icon } from "@/components/ui/core";
import WorldImage from "@/components/ui/WorldImage";
import { divisionUrl } from "@/lib/core/division-address.js";
import { DIVISION_SHORT, DIVISION_SLUGS } from "@/lib/world";

/* The Group's first screen (30 Dec 2026): the four divisions side by side from edge to edge (two by two on a phone), equal and each in its own
   colours, over the company's motto. On a computer the one pointed at opens wider. */

const PICTURES = {
  prints: { name: "prints-packaging", at: "object-[58%_50%]" },
  multimedia: { name: "mm-hero", at: "object-[82%_50%]" },
  apparel: { name: "ap-merch", at: "object-[32%_50%]" },
  aid: { name: "aid-education", at: "object-[68%_50%]" },
};

export default function GroupHero({ ask }) {
  return (
    <section className="overflow-hidden bg-band text-on-band">
      {/* Leaning panels: each list item leans, its picture and name stand straight again. */}
      <ul className="-mx-4 grid h-[min(48svh,410px)] grid-cols-2 grid-rows-2 gap-1.5 sm:-mx-[4vw] sm:flex sm:h-[min(52svh,520px)] sm:gap-2.5">
        {DIVISION_SLUGS.map((d) => (
          <li
            key={d}
            data-world={d}
            className="relative min-w-0 -skew-x-[7deg] overflow-hidden bg-band sm:flex-1 transition-[flex-grow] duration-700 ease-out motion-reduce:transition-none lg:focus-within:grow-[1.35] lg:hover:grow-[1.35]"
          >
            <Link href={divisionUrl(d)} className="absolute inset-0 text-on-band no-underline outline-offset-[-6px]">
              <span className="absolute inset-y-0 -inset-x-[40px] skew-x-[7deg] sm:-inset-x-[70px]">
                <WorldImage
                  name={PICTURES[d].name}
                  priority
                  ratio="h-full"
                  className={`absolute inset-0 ${PICTURES[d].at}`}
                  sizes="(min-width: 640px) 800px, 640px"
                />
              </span>
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-band via-band/70 to-band/0"
              />
              <span className="absolute inset-x-0 bottom-0 flex skew-x-[7deg] items-center justify-center gap-2 pb-4 text-[17px] font-semibold tracking-[-0.01em] sm:pb-7 sm:text-[20px] lg:text-[24px]">
                {DIVISION_SHORT[d]}
                <Icon name="right" size={14} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="wrap band-in grid gap-6 pb-14 pt-9 sm:pb-16 sm:pt-12 lg:grid-cols-[1.5fr_1fr] lg:items-end lg:gap-16 lg:pb-20">
        <h1 className="!text-[clamp(2.75rem,7vw,5.75rem)] !font-bold !leading-[0.98] !tracking-[-0.04em]">
          Ethics at Heart, <br className="hidden sm:block" />
          Value in Hand.
        </h1>
        <div>
          <p className="max-w-[27em] text-[17px] leading-relaxed text-on-band/85 sm:text-[19px]">
            Printing, multimedia, apparel and community support from one company in Kaduna, Nigeria.
          </p>
          <Link
            href={ask.href}
            className="press mt-7 inline-flex min-h-[52px] items-center rounded-full bg-on-band px-7 font-semibold text-band no-underline"
          >
            {ask.label}
          </Link>
        </div>
      </div>
    </section>
  );
}
