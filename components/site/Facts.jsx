/** Facts about the page for Google (schema.org), from lib/seo.js. Visitors do not see them. */
export default function Facts({ of }) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": of }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
