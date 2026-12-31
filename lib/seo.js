// What search engines and shared links are told about each page. Every public page builds its metadata here, because
// Next.js replaces the whole openGraph block when a page sets any of it, and a page left out would show the home page's.
import site from "./site.json";
import { mainUrl, divisionUrl } from "./core/division-address.js";
import { serviceCard, shareImage } from "./core/share.js";
import { workUrl } from "./core/work.js";

const BASE = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const full = (url) => new URL(url, BASE()).href;
const GROUP = site.company.name;
/** Google cuts a description at about 160 characters, so cut it ourselves at a word. */
export const short = (text, max = 160) => {
  const t = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).replace(/[\s,;:.]+\S*$/, "")}…`;
};

/** A public page. `url`: its one true address (so copies with ?tracking or on another host count as this page).
 *  `card`: a picture from lib/core/share.js; `picture`: the page's own picture instead. `index: false` keeps an empty page out of search results. */
export function pageMeta({
  title,
  description,
  url,
  card = "group",
  siteName = GROUP,
  index = true,
  article,
  picture,
}) {
  const about = short(description),
    images = [picture ? { url: full(picture), alt: title } : shareImage(card, BASE())];
  return {
    title: { absolute: title },
    description: about,
    alternates: { canonical: full(url) },
    ...(index ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      type: article ? "article" : "website",
      ...(article?.date ? { publishedTime: new Date(article.date).toISOString() } : {}),
      title,
      description: about,
      url: full(url),
      siteName,
      locale: "en_NG",
      images,
    },
    twitter: { card: "summary_large_image", title, description: about, images },
  };
}
/** A page of the group's own address. */
export const groupMeta = (path, m) => pageMeta({ ...m, url: mainUrl(path) });
/** A page of a division's address. */
export const divisionMeta = (d, path, m) =>
  pageMeta({ card: d.slug, siteName: d.name, ...m, url: divisionUrl(d.slug, path) });

/** Each division's home page in search results: what it does and where, in the words people search with. */
export const DIVISION_TEXT = {
  prints: {
    title: "Zulhaco Prints | Printing and Branding in Kaduna, Nigeria",
    description:
      "Business cards, flyers, banners, brochures, packaging and brand design from Kaduna, delivered across Nigeria. Send your details and get a written quote.",
  },
  multimedia: {
    title: "Zulhaco Multimedia | Design, Photography and Video in Kaduna",
    description:
      "Graphic design, photography, video production and social media content for brands, events and individuals in Kaduna, Nigeria.",
  },
  apparel: {
    title: "Zulhaco Apparel | Uniforms and Custom Clothing in Kaduna",
    description:
      "Custom tailoring, school and corporate uniforms, branded T-shirts, caps, bags and embroidery for individuals and organisations in Kaduna, Nigeria.",
  },
  aid: {
    title: "Zulhaco Aid | Community Support in Kaduna, Nigeria",
    description:
      "The humanitarian and community division of Zulhaco Group: educational support, community development and humanitarian assistance from Kaduna, Nigeria.",
  },
};

const PRIVATE = {
  quote: ["Your quote from Zulhaco", "Open the link to see the details and accept your quote."],
  invoice: ["Your invoice from Zulhaco", "Open the link to see your invoice."],
  pay: ["Pay Zulhaco online", "Open the link to pay safely by card, bank transfer or USSD."],
  job: ["Your job with Zulhaco", "Open the link to follow your job, check your proof and message us."],
};
/** A page only its customer should read. The card a chat shows is general: no name, number, amount or job. */
export function privateMeta(kind, title) {
  const [t, d] = PRIVATE[kind],
    images = [shareImage(kind, BASE())];
  return {
    title,
    description: d,
    robots: { index: false, follow: false },
    openGraph: { type: "website", title: t, description: d, siteName: GROUP, locale: "en_NG", images },
    twitter: { card: "summary_large_image", title: t, description: d, images },
  };
}

/* ---- Facts for Google (schema.org) ---- */
const ORG = () => `${full(mainUrl("/"))}#company`;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** 0803... as +234803..., the form Google asks for. */
export const intlPhone = (p) =>
  String(p || "")
    .replace(/[^\d+]/g, "")
    .replace(/^0/, "+234");

export const companyFacts = (s) => ({
  "@type": "LocalBusiness",
  "@id": ORG(),
  name: GROUP,
  legalName: site.company.legal,
  slogan: site.company.tagline,
  url: full(mainUrl("/")),
  logo: full(mainUrl("/icons/icon-512.png")),
  image: shareImage("group", BASE()).url,
  email: s.email,
  telephone: intlPhone(s.phones?.[0]),
  address: {
    "@type": "PostalAddress",
    streetAddress: "Nc2 Jama’a Road, by Lagos Street, Kaduna North",
    addressLocality: "Kaduna",
    addressRegion: "Kaduna State",
    addressCountry: "NG",
  },
  areaServed: { "@type": "Country", name: "Nigeria" },
  openingHoursSpecification: Object.entries(s.schedule || {})
    .filter(([, t]) => t)
    .map(([d, [open, close]]) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: DAYS[d],
      opens: clock(open),
      closes: clock(close),
    })),
  sameAs: Object.values(s.social || {}).filter((u) => /^https:\/\//.test(u)),
});
const website = (name, url) => ({ "@type": "WebSite", name, url: full(url), publisher: { "@id": ORG() } });
export const homeFacts = (s) => [companyFacts(s), website(GROUP, mainUrl("/"))];
export const divisionFacts = (d, services) => [
  website(d.name, divisionUrl(d.slug)),
  {
    "@type": "Organization",
    "@id": `${full(divisionUrl(d.slug))}#division`,
    name: d.name,
    description: d.summary,
    url: full(divisionUrl(d.slug)),
    parentOrganization: { "@id": ORG(), "@type": "Organization", name: GROUP, url: full(mainUrl("/")) },
    ...(services.length
      ? {
          hasOfferCatalog: {
            "@type": "OfferCatalog",
            name: `${d.name} services`,
            itemListElement: services.map((x) => ({
              "@type": "Offer",
              itemOffered: {
                "@type": "Service",
                name: x.title,
                url: full(divisionUrl(d.slug, `/services/${x.slug}`)),
              },
            })),
          },
        }
      : {}),
  },
];
export const trail = (...steps) => ({
  "@type": "BreadcrumbList",
  itemListElement: steps.map(([name, url], i) => ({
    "@type": "ListItem",
    position: i + 1,
    name,
    item: full(url),
  })),
});
export const serviceText = (s, d) =>
  s.summary || `${s.title} from ${d.name} in Kaduna, Nigeria. Tell us what you need and we will get back to you.`;
export const serviceFacts = (s, d) => [
  {
    "@type": "Service",
    name: s.title,
    description: serviceText(s, d),
    url: full(divisionUrl(d.slug, `/services/${s.slug}`)),
    image: shareImage(serviceCard(s), BASE()).url,
    areaServed: { "@type": "Country", name: "Nigeria" },
    provider: { "@type": "Organization", name: d.name, url: full(divisionUrl(d.slug)) },
  },
  trail([GROUP, mainUrl("/")], [d.name, divisionUrl(d.slug)], [s.title, divisionUrl(d.slug, `/services/${s.slug}`)]),
];
/** A piece of finished work. A shared link shows its cover. */
export const workText = (w) =>
  w.description ||
  `${w.title}${w.kind ? `, ${w.kind.toLowerCase()}` : ""}, finished by ${workBy(w)} in Kaduna, Nigeria.`;
const workBy = (w) => site.divisions.find((d) => d.slug === w.division)?.name || GROUP;
export const workMeta = (w) =>
  pageMeta({
    title: `${w.title} | ${workBy(w)}`,
    description: workText(w),
    url: workUrl(w),
    siteName: workBy(w),
    picture: w.images[0],
  });
export const workFacts = (w) => [
  {
    "@type": "CreativeWork",
    name: w.title,
    description: short(workText(w)),
    image: w.images,
    url: full(workUrl(w)),
    creator: { "@id": ORG(), "@type": "Organization", name: GROUP },
  },
  trail(
    [workBy(w), w.division === "group" ? mainUrl("/") : divisionUrl(w.division)],
    ["Our work", w.division === "group" ? mainUrl("/portfolio") : divisionUrl(w.division, "/portfolio")],
    [w.title, workUrl(w)]
  ),
];
export const postFacts = (p) => [
  {
    "@type": "Article",
    headline: p.title,
    description: short(p.excerpt || p.body),
    ...(p.date ? { datePublished: new Date(p.date).toISOString() } : {}),
    image: p.images?.[0] || shareImage("group", BASE()).url,
    author: { "@id": ORG(), "@type": "Organization", name: GROUP },
    publisher: { "@id": ORG(), "@type": "Organization", name: GROUP },
    url: full(mainUrl(`/insights/${p.slug}`)),
  },
];
export const faqFacts = (rows) => [
  {
    "@type": "FAQPage",
    mainEntity: rows.map((f) => ({
      "@type": "Question",
      name: f.title,
      acceptedAnswer: { "@type": "Answer", text: f.body },
    })),
  },
];
