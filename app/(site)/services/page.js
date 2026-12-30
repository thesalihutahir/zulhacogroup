import { getSettings } from "@/lib/settings";
import { requestLink } from "@/lib/core/quote-divisions.js";
import Link from "next/link";
import site from "@/lib/site.json";
import WorldImage from "@/components/ui/WorldImage";
import { Button, Icon } from "@/components/ui/core";
import { HERO_OF } from "@/lib/images";
import { Band, Heading, DivisionMark } from "@/components/site/web";
import { DIVISION_SHORT } from "@/lib/world";
import { getServices } from "@/lib/content";
import { DIVISION_WORDS } from "@/lib/core/offer.js";
import { askUrl, divisionUrl } from "@/lib/core/division-address.js";
import { groupMeta } from "@/lib/seo";

export const metadata = groupMeta("/services", {
  title: "Our Services: Printing, Media and Apparel | Zulhaco Group",
  description:
    "Printing and branding, photography and video, uniforms and custom clothing, and community support. Choose the Zulhaco division that fits what you need.",
});

/** "Explore our services" (approved 23 Dec 2026): every division in its own section and colours, so a visitor goes
 *  straight to the right one. /divisions opens this page. */
export default async function Services() {
  const [settings, services] = await Promise.all([getSettings(), getServices()]);
  return (
    <>
      <Band className="!pb-8 !pt-10 sm:!pb-10 sm:!pt-14">
        <Heading
          as="h1"
          title="Our services"
          lead="Choose the division that fits what you need. Each has its own team, prices and request form."
        />
        <nav aria-label="Divisions" className="mt-6 flex flex-wrap gap-2">
          {site.divisions.map((d) => (
            <a
              key={d.slug}
              href={`#${d.slug}`}
              className="rounded-full border-[1.5px] border-line px-4 py-2 text-[15px] font-medium text-fg no-underline transition-colors hover:border-fg/40"
            >
              {DIVISION_SHORT[d.slug]}
            </a>
          ))}
        </nav>
      </Band>

      {site.divisions.map((d, i) => {
        const link = requestLink(settings, d.slug);
        const ask =
          d.slug === "aid"
            ? { label: "Support our work", href: "/donate" }
            : { label: link.label, href: askUrl(d.slug, link) };
        return (
          <section key={d.slug} id={d.slug} data-world={d.slug} className="scroll-mt-20 bg-page">
            <div
              className={`wrap grid items-center gap-8 border-t border-line py-12 sm:py-16 lg:grid-cols-2 lg:gap-14 ${i % 2 ? "lg:[&>*:first-child]:order-2" : ""}`}
            >
              <div>
                <DivisionMark world={d.slug} />
                <h2 className="mt-4 !text-[clamp(1.75rem,3.5vw,2.25rem)] !font-bold !leading-[1.1] !tracking-[-0.035em]">
                  {d.name}
                </h2>
                {d.tagline && <p className="mt-1 text-sm font-semibold text-primary">{d.tagline}</p>}
                <p className="mt-3 text-[17px] leading-relaxed text-muted">{DIVISION_WORDS[d.slug].does}</p>
                <ul className="mt-5">
                  {services
                    .filter((x) => x.division === d.slug)
                    .map((x) => (
                      <li key={x.id} className="border-b border-line">
                        <Link
                          href={divisionUrl(d.slug, `/services/${x.slug}`)}
                          className="flex min-h-[52px] items-center justify-between gap-4 py-2 text-[17px] font-medium leading-snug text-fg no-underline hover:underline"
                        >
                          {x.title}
                          <Icon name="right" size={14} className="shrink-0 text-muted" />
                        </Link>
                      </li>
                    ))}
                </ul>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Button href={ask.href}>{ask.label}</Button>
                  <Button href={divisionUrl(d.slug)} variant="outline">
                    Visit {DIVISION_SHORT[d.slug]}
                    <Icon name="right" size={16} />
                  </Button>
                </div>
              </div>
              <WorldImage
                name={HERO_OF[d.slug]}
                alt=""
                ratio="aspect-[16/10]"
                className="rounded-[20px]"
                sizes="(min-width: 1024px) 45vw, 100vw"
              />
            </div>
          </section>
        );
      })}

      <Band tone="alt" inner="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <Heading
          title="Not sure which one you need?"
          lead="Tell us what you want to make and we will point you to the right team."
        />
        <Button href="/contact" size="lg">
          Talk to us
        </Button>
      </Band>
    </>
  );
}
