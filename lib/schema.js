// Field definitions for the schema-driven content editor (admin) and server-side sanitising.
const DIV = { key: "division", label: "Division", type: "division", required: true };
const PUB = { key: "published", label: "Published", type: "checkbox" };
export const SCHEMAS = {
  services: {
    label: "Services",
    titleKey: "title",
    fields: [
      { key: "title", label: "Title", type: "text", required: true },
      DIV,
      { key: "slug", label: "URL slug (auto if empty)", type: "text" },
      { key: "summary", label: "Short summary", type: "textarea" },
      { key: "body", label: "Full description", type: "textarea", rows: 8 },
      { key: "images", label: "Images", type: "images" },
      { key: "order", label: "Display order (small first)", type: "number" },
      PUB,
    ],
  },
  portfolio: {
    label: "Our work",
    titleKey: "title",
    fields: [
      { key: "title", label: "Name of the work", type: "text", required: true },
      DIV,
      // The service it belongs to (its slug); checked in the content route.
      { key: "service", label: "Kind of work", type: "text" },
      { key: "client", label: "Client (only if they agreed to be named)", type: "text" },
      { key: "description", label: "Description", type: "textarea", rows: 5 },
      { key: "images", label: "Images", type: "images" },
      { key: "date", label: "Date completed", type: "date" },
      { key: "featured", label: "Show it on the home page", type: "checkbox" },
      PUB,
    ],
  },
  posts: {
    label: "Insights",
    titleKey: "title",
    fields: [
      { key: "title", label: "Title", type: "text", required: true },
      { key: "slug", label: "URL slug (auto if empty)", type: "text" },
      { key: "excerpt", label: "Excerpt", type: "textarea" },
      { key: "body", label: "Article text", type: "textarea", rows: 14 },
      { key: "images", label: "Cover image", type: "images", max: 1 },
      { key: "date", label: "Publish date", type: "date" },
      PUB,
    ],
  },
  faqs: {
    label: "FAQs",
    titleKey: "question",
    fields: [
      { key: "question", label: "Question", type: "text", required: true },
      { key: "answer", label: "Answer", type: "textarea", rows: 5, required: true },
      { key: "order", label: "Display order", type: "number" },
      PUB,
    ],
  },
};
