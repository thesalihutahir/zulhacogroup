import { notFound } from "next/navigation";
import { getServices, getService, getDivision } from "@/lib/content";
import { FORM_FIELDS } from "@/lib/forms";
import { HERO_OF, serviceImage, imageSrc } from "@/lib/images";
import WorldImage from "@/components/ui/WorldImage";
import { Button, Icon } from "@/components/ui/core";
import { PageHeader, Section, Row, RowList, StickyBar } from "@/components/ui/app";
import { WorldMark } from "@/components/theme/WorldSync";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export async function generateStaticParams() {
  return [];
}
export async function generateMetadata({ params }) {
  const s = await getService((await params).slug);
  return s ? { title: s.title, description: s.summary || undefined } : {};
}

/** Service: a product-style screen. Prices and turnaround appear only once the founders confirm them. */
export default async function ServicePage({ params }) {
  const { slug } = await params;
  const s = await getService(slug);
  if (!s) notFound();
  const d = getDivision(s.division);
  const all = await getServices(s.division);
  const idx = all.findIndex((x) => x.slug === slug);
  const related = all.filter((x) => x.slug !== slug).slice(0, 4);
  const asks = (FORM_FIELDS[s.division] || [])
    .filter((f) => f.type !== "textarea" || f.required)
    .slice(0, 5)
    .map((f) => f.label);
  const quote = `/request-quote?division=${s.division}&service=${s.slug}`;
  return (
    <div data-world={s.division} className="wrap max-w-3xl pb-10 pt-2 lg:pt-4">
      <WorldMark world={s.division} />
      <PageHeader title={s.title} sub={d.name} back={`/divisions/${s.division}`} backLabel={`Back to ${d.name}`} />

      <div className="overflow-hidden rounded-hero bg-card shadow-sm">
        {s.images?.[0] ? (
          <img src={s.images[0]} alt={s.title} className="aspect-[16/10] w-full object-cover" />
        ) : (
          <WorldImage
            name={idx >= 0 ? serviceImage(s.division, idx) : HERO_OF[s.division]}
            alt=""
            ratio="aspect-[16/10]"
            sizes="(min-width: 768px) 768px, 100vw"
            priority
          />
        )}
        {(s.summary || s.body) && (
          <div className="space-y-3 p-5 text-[16px] sm:p-6">
            {s.summary && <p className="text-[17px] font-medium">{s.summary}</p>}
            {s.body &&
              s.body.split(/\n\n+/).map((p, i) => (
                <p key={i} className="text-muted">
                  {p}
                </p>
              ))}
          </div>
        )}
      </div>

      {s.images?.length > 1 && (
        <ul className="no-scrollbar -mx-5 mt-3 flex gap-3 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          {s.images.slice(1).map((u) => (
            <li key={u} className="w-[60vw] max-w-[260px] shrink-0">
              <img src={u} alt={s.title} className="aspect-[4/3] w-full rounded-card object-cover" loading="lazy" />
            </li>
          ))}
        </ul>
      )}

      {asks.length > 0 && (
        <Section title="What to tell us" id="prepare">
          <ul className="grid gap-2 rounded-card bg-card p-5 shadow-sm sm:grid-cols-2">
            {asks.map((a) => (
              <li key={a} className="flex items-center gap-2 text-[15px]">
                <Icon name="check" size={18} className="shrink-0 text-link" />
                {a}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <StickyBar>
        <Button href={quote} icon="plus" block size="lg">
          Request a quote for this
        </Button>
      </StickyBar>

      {related.length > 0 && (
        <Section title={`More from ${d.name}`} id="more">
          <RowList>
            {related.map((r) => (
              <Row
                key={r.id}
                href={`/services/${r.slug}`}
                lead={
                  <img
                    src={r.images?.[0] || imageSrc(serviceImage(s.division, all.indexOf(r)))}
                    alt=""
                    loading="lazy"
                    className="h-14 w-14 shrink-0 rounded-xl object-cover"
                  />
                }
                title={r.title}
                sub={r.summary}
              />
            ))}
          </RowList>
        </Section>
      )}
      <div className="h-20 sm:hidden" aria-hidden="true" />
    </div>
  );
}
