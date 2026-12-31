import { getSettings } from "@/lib/settings";
import { requestLink } from "@/lib/core/quote-divisions.js";
import { notFound, permanentRedirect } from "next/navigation";
import { getPortfolio, getProducts, getServices, getService, getDivision } from "@/lib/content";
import { FORM_FIELDS } from "@/lib/forms";
import { HERO_OF, serviceImage, imageSrc } from "@/lib/images";
import WorldImage from "@/components/ui/WorldImage";
import { Button, Icon } from "@/components/ui/core";
import Link from "next/link";
import { askUrl, divisionUrl } from "@/lib/core/division-address.js";
import { DIVISION_WORDS, MOVED_SERVICES } from "@/lib/core/offer.js";
import { itemKey } from "@/lib/core/request-form.js";
import { usualProducts } from "@/lib/core/products.js";
import { serviceCard } from "@/lib/core/share.js";
import Facts from "@/components/site/Facts";
import Products from "@/components/site/Products";
import { WorkCards } from "@/components/site/Work";
import { Band, Heading } from "@/components/site/web";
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

/** One kind of work a division does (30 Dec 2026): its picture, then every product staff put under it on the Prices page,
 *  each with a sample picture and an order button. Zulhaco Aid sells nothing, so its pages have no products. */
export default async function ServicePage({ params }) {
  const { slug: division, service: slug } = await params;
  const s = await getService(slug);
  if (!s && MOVED_SERVICES[slug] && division === "prints")
    permanentRedirect(divisionUrl("prints", `/services/${MOVED_SERVICES[slug]}`));
  if (!s || s.division !== division) notFound();
  const d = getDivision(division),
    sells = division !== "aid";
  const [all, settings, own, work] = await Promise.all([
    getServices(division),
    getSettings(),
    sells ? getProducts(division, slug) : [],
    getPortfolio(division),
  ]);
  const done = work.filter((w) => w.service === slug).slice(0, 4);
  const products = own.length ? own : usualProducts(division, slug);
  const related = all.filter((x) => x.slug !== slug);
  const picture = (x) => x.images?.[0] || imageSrc(serviceImage(division, all.indexOf(x)));
  const at = all.findIndex((x) => x.slug === slug);
  const ask = requestLink(settings, division, { service: slug });
  // Straight to the request form with the product chosen, or to the contact page while the division takes no requests.
  const order = (p) => ({
    href: askUrl(division, requestLink(settings, division, { service: slug, [itemKey(division)]: p.name })),
    label: ask.open ? "Order" : "Ask",
  });
  const tells = (FORM_FIELDS[division] || [])
    .filter((f) => f.type !== "textarea" || f.required)
    .slice(0, 5)
    .map((f) => f.label);
  return (
    <div data-world={division} className="bg-page">
      <Facts of={serviceFacts(s, d)} />
      <section className="relative isolate flex min-h-[340px] items-end overflow-hidden bg-band text-on-band sm:min-h-[420px]">
        <div className="absolute inset-0 -z-10">
          {s.images?.[0] ? (
            <img src={s.images[0]} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <WorldImage
              name={at >= 0 ? serviceImage(division, at) : HERO_OF[division]}
              ratio="h-full"
              className="absolute inset-0"
              priority
            />
          )}
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-band from-15% via-band/65 via-60% to-band/10"
          />
        </div>
        <div className="wrap band-in pb-9 pt-6 sm:pb-12">
          <Link
            href={divisionUrl(division, "/#services")}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-on-band/40 px-4 text-sm font-semibold text-on-band no-underline transition-colors hover:border-on-band/80"
          >
            <Icon name="left" size={14} />
            {d.name}
          </Link>
          <h1 className="mt-16 max-w-[13em] !text-[clamp(2.25rem,6vw,4rem)] !font-bold !leading-[1.02] !tracking-[-0.04em]">
            {s.title}
          </h1>
          <p className="mt-3 max-w-[36em] text-[17px] leading-relaxed text-on-band/90">
            {s.summary || DIVISION_WORDS[division].lead}
          </p>
        </div>
      </section>

      {(products.length > 0 || s.body) && (
        <Band id="products">
          {products.length > 0 && (
            <>
              <Heading
                title="Choose what you need"
                lead={
                  ask.open
                    ? "Order any of them online. You receive a clear quotation before any work begins."
                    : "Ask us about any of them and we will guide you."
                }
              />
              <Products items={products} order={order} />
            </>
          )}
          {s.body && (
            <div
              className={`max-w-[42em] space-y-3 text-[17px] leading-relaxed text-muted ${products.length ? "mt-14" : ""}`}
            >
              {s.body.split(/\n\n+/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          )}
        </Band>
      )}

      {!products.length && sells && tells.length > 0 && (
        <Band id="prepare" inner="grid gap-8 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
          <Heading title="What to tell us" lead="It helps us give you a clear quotation the first time." />
          <ul className="grid content-start">
            {tells.map((a) => (
              <li key={a} className="border-b border-line py-4 text-[17px] font-medium first:pt-0">
                {a.replace(/\?$/, "")}
              </li>
            ))}
          </ul>
        </Band>
      )}

      {done.length > 0 && (
        <Band tone="alt" id="work">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Heading title="Work we have finished" />
            <Button href={divisionUrl(division, `/portfolio?show=${slug}`)} variant="outline">
              See all our work
            </Button>
          </div>
          <WorkCards items={done} className="mt-8 sm:mt-10" />
        </Band>
      )}

      <Band tone="dark" id="start" inner="flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
        <h2 className="max-w-[16em] !text-[clamp(1.75rem,4vw,2.75rem)] !font-bold !leading-[1.08] !tracking-[-0.04em]">
          {!sells ? "Work with us." : products.length ? "Need something else?" : "Tell us what you need."}
        </h2>
        <Link
          href={askUrl(division, ask)}
          className="press inline-flex min-h-[52px] items-center justify-center self-start rounded-full bg-on-band px-7 font-semibold text-band no-underline"
        >
          {ask.label}
        </Link>
      </Band>

      {related.length > 0 && (
        <Band id="more">
          <Heading title={`More from ${d.name}`} />
          <ul className="mt-6 grid sm:grid-cols-2 sm:gap-x-12">
            {related.map((r) => (
              <li key={r.id} className="border-b border-line">
                <Link
                  href={divisionUrl(division, `/services/${r.slug}`)}
                  className="group flex items-center gap-4 py-4 text-fg no-underline"
                >
                  <img src={picture(r)} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-2xl object-cover" />
                  <h3 className="min-w-0 flex-1 !text-[17px] !font-semibold !leading-snug group-hover:underline">
                    {r.title}
                  </h3>
                  <Icon name="right" size={16} className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </Band>
      )}
    </div>
  );
}
