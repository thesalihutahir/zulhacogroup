import { Suspense } from "react";
import { getSettings } from "@/lib/settings";
import { getPortfolio, getPosts, getFaqs } from "@/lib/content";
import PublicNav from "./PublicNav";
import AttributionCapture from "@/components/site/AttributionCapture";
import { WorldSync } from "@/components/theme/WorldSync";
import { DIVISION_IDS, requestLink } from "@/lib/core/quote-divisions.js";
import site from "@/lib/site.json";
import { waLink } from "@/lib/format";

/** Public shell. The page colour world is kept on <html> by WorldSync, so header and page follow the division.
 *  `division`: this is that division's own website, so the menu is about the division.
 *  The signed-in account does not use this shell: see app/(client)/layout.js. */
export default async function PublicShell({ division = null, children }) {
  const [s, work, posts, faqs] = await Promise.all([getSettings(), getPortfolio(division), getPosts(), getFaqs()]);
  // Sections with nothing published are left out of the menus until they have content.
  const hide = [!work.length && "/portfolio", !posts.length && "/insights", !faqs.length && "/faq"].filter(Boolean);
  const quote = Object.fromEntries(DIVISION_IDS.map((d) => [d, requestLink(s, d)]));
  quote.group = requestLink(s);
  const contact = {
    phones: s.phones || [],
    email: s.email,
    whatsapp: s.whatsapp && waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry."),
    hours: s.hoursText || site.company.hours || [],
  };
  return (
    <div className="min-h-screen bg-page">
      <a
        href="#main"
        className="sr-only z-[60] rounded-full bg-fg px-4 py-2 text-page focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <Suspense fallback={null}>
        <WorldSync />
      </Suspense>
      <AttributionCapture />
      <PublicNav division={division} hide={hide} contact={contact} quote={quote}>
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
      </PublicNav>
    </div>
  );
}
