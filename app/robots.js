// Search engines may read everything but the API. Pages that must stay out of search results (accounts, quotes, invoices,
// the admin) say so themselves, with "noindex" on the page and in the header (next.config.js). They are not listed here
// on purpose: a page a robot may not open can still be listed by its address alone, and chat apps that follow this file
// would show no preview for a customer's link.
export default function robots() {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
