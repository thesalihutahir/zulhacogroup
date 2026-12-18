import Link from "next/link";
import { notFound } from "next/navigation";
import { getServices, getService, getDivision } from "@/lib/content";
import { FORM_FIELDS } from "@/lib/forms";
import { HERO_OF } from "@/lib/images";
import WorldImage from "@/components/ui/WorldImage";
import { Button, Icon } from "@/components/ui/core";
import { svcImg } from "@/components/world/shared";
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
export default async function ServicePage({ params }) {
  const { slug } = await params;
  const s = await getService(slug);
  if (!s) notFound();
  const d = getDivision(s.division);
  const all = await getServices(s.division);
  const idx = all.findIndex((x) => x.slug === slug);
  const related = all.filter((x) => x.slug !== slug).slice(0, 3);
  const asks = (FORM_FIELDS[s.division] || [])
    .filter((f) => f.type !== "textarea" || f.required)
    .slice(0, 5)
    .map((f) => f.label);
  return (
    <div data-world={s.division}>
      <WorldMark world={s.division} />
      <section id="about" className="section">
        <div className="wrap grid items-center gap-10 md:grid-cols-2 lg:gap-16">
          <div>
            <Link href={`/divisions/${s.division}`} className="kicker mb-3 inline-flex items-center gap-1 no-underline">
              <Icon name="left" size={14} />
              {d.name}
            </Link>
            <h1 className="hero-in hero-in-1 mb-4 !text-[clamp(2.2rem,6vw,3.8rem)]">{s.title}</h1>
            {s.summary && <p className="hero-in hero-in-2 mb-5 max-w-md text-lg text-muted">{s.summary}</p>}
            {s.body && (
              <div className="hero-in hero-in-3 mb-6 max-w-md space-y-3 text-muted">
                {s.body.split(/\n\n+/).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            )}
            <Button
              href={`/request-quote?division=${s.division}&service=${s.slug}`}
              size="lg"
              icon="arrow"
              className="hero-in hero-in-4 !rounded-[var(--r-btn)]"
            >
              Request a quote for this
            </Button>
          </div>
          <div className="hero-in hero-in-3 aspect-[4/3] overflow-hidden r-card bg-panel">
            {s.images?.[0] ? (
              <img src={s.images[0]} alt={s.title} className="h-full w-full object-cover" />
            ) : (
              <WorldImage name={HERO_OF[s.division]} alt="" ratio="h-full" sizes="(min-width: 768px) 50vw, 100vw" />
            )}
          </div>
        </div>
      </section>
      {s.images?.length > 1 && (
        <section className="section !pt-0">
          <div className="wrap grid gap-4 sm:grid-cols-2">
            {s.images.slice(1).map((u) => (
              <img key={u} src={u} alt={s.title} className="r-card w-full object-cover" loading="lazy" />
            ))}
          </div>
        </section>
      )}
      {asks.length > 0 && (
        <section id="prepare" className="section !pt-0">
          <div className="wrap">
            <div className="reveal r-card bg-tint p-6 sm:p-10">
              <h2 className="mb-5 !text-2xl">What to tell us</h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {asks.map((a) => (
                  <li key={a} className="flex items-center gap-2">
                    <Icon name="check" size={18} className="text-link" />
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}
      {related.length > 0 && (
        <section id="more" className="section !pt-0">
          <div className="wrap">
            <p className="kicker">More from {d.name}</p>
            <div className="grid gap-4 sm:grid-cols-3">
              {related.map((r, i) => (
                <Link
                  key={r.id}
                  href={`/services/${r.slug}`}
                  className="group reveal block overflow-hidden r-card bg-card no-underline shadow-sm ring-1 ring-line transition hover:-translate-y-1 hover:shadow-md"
                >
                  <div className="aspect-[16/10] overflow-hidden">{svcImg(r, d, i + idx + 1)}</div>
                  <p className="p-4">{r.title}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
