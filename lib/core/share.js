// What a shared link looks like on WhatsApp, Facebook, LinkedIn and X. Pure, so the pages, the tests and the script
// that draws the pictures (scripts/share-images.mjs) agree. One picture per name, in public/share/<name>.jpg.
//
// Pages only a customer should read (quotes, invoices, paying, jobs) get a general card: never a name, a number, an
// amount or a job title, because the card shows to everyone in the chat the link is sent to.

/** WhatsApp and Facebook remember a picture by its address. Raise this after redrawing any of them. */
export const VERSION = 1;

/** `photo` is a name from lib/images.js. Printing is done by partners, so no picture here shows machines. */
export const SHARE_CARDS = {
  group: {
    world: "group",
    title: "Printing, media, apparel and community support",
    sub: "Kaduna, Nigeria",
    photo: "group-hero",
    at: "60% center",
  },
  prints: {
    world: "prints",
    title: "Your Brand, Our Craft.",
    sub: "Branding, design and printing from Kaduna, Nigeria",
    photo: "prints-packaging",
  },
  multimedia: {
    world: "multimedia",
    title: "Design, photography and video",
    sub: "For brands, events and individuals in Nigeria",
    photo: "mm-hero",
    at: "75% center",
  },
  apparel: {
    world: "apparel",
    title: "Custom clothing, uniforms and merchandise",
    sub: "For individuals, schools and organisations",
    photo: "ap-merch",
    at: "30% center",
  },
  aid: {
    world: "aid",
    title: "Education, community and humanitarian support",
    sub: "The community division of Zulhaco Group",
    photo: "aid-community",
  },

  // One for each service the website starts with, by its address.
  "brand-identity-and-design": { world: "prints", title: "Brand identity and design", photo: "prints-design" },
  "business-cards-flyers-posters-and-banners": {
    world: "prints",
    title: "Business cards, flyers, posters and banners",
    photo: "prints-banners",
  },
  "brochures-programmes-and-invitations": {
    world: "prints",
    title: "Brochures, programmes and invitations",
    photo: "prints-brochures",
  },
  "packaging-design-and-production": {
    world: "prints",
    title: "Packaging design and production",
    photo: "prints-packaging",
  },
  "corporate-school-and-event-printing": {
    world: "prints",
    title: "Corporate, school and event printing",
    photo: "prints-posters",
  },
  "graphic-design-and-visual-communication": {
    world: "multimedia",
    title: "Graphic design and visual communication",
    photo: "mm-design",
  },
  "professional-photography": { world: "multimedia", title: "Professional photography", photo: "mm-photo" },
  "cinematography-and-video-production": {
    world: "multimedia",
    title: "Cinematography and video production",
    photo: "mm-cinema",
  },
  "business-commercials": { world: "multimedia", title: "Business commercials", photo: "mm-commercial" },
  "social-media-content-and-handling": {
    world: "multimedia",
    title: "Social media content and handling",
    photo: "mm-social",
  },
  "custom-tailoring-and-made-to-measure-clothing": {
    world: "apparel",
    title: "Custom tailoring and made-to-measure clothing",
    photo: "ap-fitting",
    at: "70% center",
  },
  "corporate-institutional-and-school-uniforms": {
    world: "apparel",
    title: "Corporate, institutional and school uniforms",
    photo: "ap-uniforms",
  },
  "branded-t-shirts-caps-and-bags": { world: "apparel", title: "Branded T-shirts, caps and bags", photo: "ap-merch" },
  "embroidery-and-customised-detailing": {
    world: "apparel",
    title: "Embroidery and customised detailing",
    photo: "ap-swatches",
  },
  "educational-support": { world: "aid", title: "Educational support", photo: "aid-education" },
  "community-development": { world: "aid", title: "Community development", photo: "aid-community" },
  "humanitarian-assistance": { world: "aid", title: "Humanitarian assistance", photo: "aid-relief" },
  "charitable-initiatives": { world: "aid", title: "Charitable initiatives", photo: "aid-donate" },

  // Links sent to customers.
  quote: { world: "group", title: "Your quote", sub: "Open it to see the details and accept it" },
  invoice: { world: "group", title: "Your invoice", sub: "Open it to see the details" },
  pay: { world: "group", title: "Pay online", sub: "By card, bank transfer or USSD" },
  job: { world: "group", title: "Your job", sub: "Follow it, check your proof and message us" },
};
for (const c of Object.values(SHARE_CARDS)) c.sub ??= `${c.world === "aid" ? "Kaduna" : "From Kaduna"}, Nigeria`;

const WIDE = { width: 1200, height: 630, type: "image/jpeg" };
/** The picture for a card, as the metadata of a page wants it. `base` is the main address. */
export function shareImage(name, base, alt) {
  const card = SHARE_CARDS[name] || SHARE_CARDS.group,
    file = SHARE_CARDS[name] ? name : "group";
  return { url: new URL(`/share/${file}.jpg?v=${VERSION}`, base).href, alt: alt || card.title, ...WIDE };
}
/** A service's own picture, or its division's when the service was added or renamed by staff. */
export const serviceCard = (s) =>
  SHARE_CARDS[s.slug]?.world === s.division && SHARE_CARDS[s.slug].title === s.title ? s.slug : s.division;

/** What the sign-in page is for, from where it leads: a job link opened signed out shows the job's card. */
export function cardForNext(next = "") {
  if (/^\/invoice\/[^/]+\/pay/.test(next)) return "pay";
  if (/^\/invoice\//.test(next)) return "invoice";
  if (/^\/quote\/|^\/account\/jobs\/[^/]+\/quote/.test(next)) return "quote";
  if (/^\/account\/jobs\/./.test(next)) return "job";
  return null;
}
