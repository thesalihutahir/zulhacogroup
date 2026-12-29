import { getSettings } from "@/lib/settings";
import { requestLink } from "@/lib/core/quote-divisions.js";
import { notFound } from "next/navigation";
import { getServices, getService, getDivision } from "@/lib/content";
import { FORM_FIELDS } from "@/lib/forms";
import { HERO_OF, serviceImage, imageSrc } from "@/lib/images";
import WorldImage from "@/components/ui/WorldImage";
import { Button, Icon } from "@/components/ui/core";
import Link from "next/link";
import { StickyBar } from "@/components/ui/app";
import { askUrl, divisionUrl } from "@/lib/core/division-address.js";
import { serviceCard } from "@/lib/core/share.js";
import Facts from "@/components/site/Facts";
import { divisionMeta, serviceFacts, serviceText } from "@/lib/seo";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export async function generateStaticParams() {
  return [];
}
export async function generateMetadata({ params }) {
  const s = await getService((await params).service),
    d = s && getDivision(s.division);
  return s
    ? divisionMeta(d, `/services/${s.slug}`, {
        title: `${s.title} | ${d.name}`,
        description: serviceText(s, d),
        card: serviceCard(s),
      })
    : {};
}

/** Service: one open page (website look). Prices and turnaround appear only once the founders confirm them. */
export default async function ServicePage({ params }) {
  const { slug: division, service: slug } = await params;
  const s = await getService(slug);
  if (!s || s.division !== division) notFound();
  const d = getDivision(s.division);
  const all = await getServices(s.division);
  const idx = all.findIndex((x) => x.slug === slug);
  const related = all.filter((x) => x.slug !== slug).slice(0, 4);
  const asks = (FORM_FIELDS[s.division] || [])
    .filter((f) => f.type !== "textarea" || f.required)
    .slice(0, 5)
    .map((f) => f.label);
  const quote = requestLink(await getSettings(), s.division, { service: s.slug });
  return (
    <div data-world={s.division} className="bg-page">
      <Facts of={serviceFacts(s, d)} />
      <section className="wrap grid gap-10 pb-14 pt-8 sm:pt-12 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pb-20">
        <div>
          <Link
            href={divisionUrl(s.division)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-link no-underline hover:underline"
          >
            <Icon name="left" size={14} />
            {d.name}
          </Link>
          <h1 className="mt-4 !text-[clamp(2.25rem,6vw,3.5rem)] !font-bold !leading-[1.03] !tracking-[-0.04em]">
            {s.title}
          </h1>
          {s.summary && <p className="mt-4 text-[19px] leading-relaxed">{s.summary}</p>}
          {s.body && (
            <div className="mt-4 space-y-3 text-[17px] leading-relaxed text-muted">
              {s.body.split(/\n\n+/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          )}
          {asks.length > 0 && (
            <div className="mt-8" id="prepare">
              <h2 className="!text-[19px] !font-bold">What to tell us</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {asks.map((a) => (
                  <li key={a} className="flex items-center gap-2 text-base">
                    <Icon name="check" size={18} className="shrink-0 text-link" />
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <StickyBar>
            <Button
              href={askUrl(s.division, quote)}
              icon={quote.open ? "plus" : "mail"}
              block
              size="lg"
              className="sm:!w-auto"
            >
              {quote.open ? "Request a quote for this" : "Contact us about this"}
            </Button>
          </StickyBar>
        </div>
        <div>
          {s.images?.[0] ? (
            <img src={s.images[0]} alt={s.title} className="aspect-[4/3] w-full rounded-[20px] object-cover" />
          ) : (
            <WorldImage
              name={idx >= 0 ? serviceImage(s.division, idx) : HERO_OF[s.division]}
              alt=""
              ratio="aspect-[4/3]"
              className="rounded-[20px]"
              sizes="(min-width: 1024px) 45vw, 100vw"
              priority
            />
          )}
          {s.images?.length > 1 && (
            <ul className="no-scrollbar -mx-5 mt-3 flex gap-3 overflow-x-auto px-5 sm:mx-0 sm:px-0">
              {s.images.slice(1).map((u) => (
                <li key={u} className="w-[60vw] max-w-[220px] shrink-0">
                  <img src={u} alt={s.title} className="aspect-[4/3] w-full rounded-2xl object-cover" loading="lazy" />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {related.length > 0 && (
        <section className="bg-panel py-14 sm:py-20" id="more">
          <div className="wrap">
            <h2 className="!text-[clamp(1.875rem,4vw,2.5rem)] !font-bold !leading-[1.1] !tracking-[-0.035em]">
              More from {d.name}
            </h2>
            <ul className="mt-8 grid sm:grid-cols-2 sm:gap-x-12">
              {related.map((r) => (
                <li key={r.id} className="border-t border-line">
                  <Link
                    href={divisionUrl(s.division, `/services/${r.slug}`)}
                    className="group flex items-center gap-4 py-5 text-fg no-underline"
                  >
                    <img
                      src={r.images?.[0] || imageSrc(serviceImage(s.division, all.indexOf(r)))}
                      alt=""
                      loading="lazy"
                      className="h-16 w-16 shrink-0 rounded-2xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="!text-[17px] !font-semibold group-hover:underline">{r.title}</h3>
                      {r.summary && <p className="mt-0.5 text-[15px] text-muted">{r.summary}</p>}
                    </div>
                    <Icon name="right" size={16} className="shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
      <div className="h-20 sm:hidden" aria-hidden="true" />
    </div>
  );
}
