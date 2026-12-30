// What Zulhaco Prints offers, in the founders' own words (company profile, 30 Dec 2026). The one list behind the public
// pages; change it here and in the company profile together.
export const OFFER_INTRO =
  "Customers can engage us for complete design and production services or supply their own artwork for production.";
export const OFFER = [
  {
    slug: "business-branding",
    name: "Business branding",
    items: [
      "Logo design and brand identity",
      "Business stationery and corporate materials",
      "Labels, stickers and product branding",
      "Signage and promotional branding",
      "Branded shirts, caps and other merchandise",
    ],
  },
  {
    slug: "printed-materials",
    name: "Printed materials",
    items: [
      "Flyers and brochures",
      "Business cards",
      "Magazines and publications",
      "Books and booklets",
      "Jotters and notebooks",
      "Invitations and event materials",
    ],
  },
  {
    slug: "event-materials",
    name: "Event materials",
    items: [
      "Invitation cards",
      "Event banners",
      "Backdrops",
      "Roll-up stands",
      "Promotional displays and related materials",
    ],
  },
  {
    slug: "souvenirs-and-promotional-products",
    name: "Souvenirs and promotional products",
    items: [
      "Gift boxes and souvenir packages",
      "Branded mugs",
      "Pens and writing materials",
      "Custom promotional items",
      "Corporate and event gifts",
    ],
  },
  {
    slug: "packaging",
    name: "Packaging",
    items: [
      "Paper bags and carrier bags",
      "Product boxes",
      "Food packaging",
      "Rigid boxes",
      "Custom packaging and branded containers",
    ],
  },
];

/** Where the five older service pages went (30 Dec 2026), so old links and search results still open. */
export const MOVED_SERVICES = {
  "brand-identity-and-design": "business-branding",
  "business-cards-flyers-posters-and-banners": "printed-materials",
  "brochures-programmes-and-invitations": "printed-materials",
  "packaging-design-and-production": "packaging",
  "corporate-school-and-event-printing": "event-materials",
};

/** From the first question to handover, as customers see it. */
export const PRINTS_STEPS = [
  ["Tell us what you need", "Send your request on our website, or reach us by phone, WhatsApp or at our office."],
  ["Receive a clear quotation", "We agree the specifications, quantity and price before any production begins."],
  ["Confirm your order", "Accept the quotation and pay the agreed deposit online or by transfer."],
  ["Approve the design", "We share a proof for you to review. Nothing goes into production until you approve it."],
  ["Production", "We coordinate production according to the type, quality and quantity of work required."],
  ["Quality check and delivery", "We inspect the work against what you approved, then arrange collection or delivery."],
];

/** What each division says about itself on its own page and in one line on the Group's. */
export const DIVISION_WORDS = {
  prints: {
    does: "Printing, branding and packaging, from the first design to final delivery.",
    lead: OFFER_INTRO,
  },
  multimedia: {
    headline: "Pictures, film and design.",
    does: "Photography, cinematography, video production, creative design and digital content.",
    lead: "For brands, events and individuals, from the first idea to the finished files.",
  },
  apparel: {
    headline: "Clothing made for you.",
    does: "Custom clothing, tailoring, uniforms, branded apparel and embroidery.",
    lead: "For individuals, schools and organisations, in the sizes and fabrics you choose.",
  },
  aid: {
    headline: "Education. Community. Care.",
    does: "Charitable initiatives, educational assistance and community development.",
    lead: "Zulhaco Aid is the social-impact division of the Group.",
  },
};
