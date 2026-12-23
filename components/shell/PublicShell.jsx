import { Suspense } from "react";
import { getSettings } from "@/lib/settings";
import { getPortfolio, getPosts, getFaqs } from "@/lib/content";
import PublicNav from "./PublicNav";
import AttributionCapture from "@/components/site/AttributionCapture";
import { WorldSync } from "@/components/theme/WorldSync";
import { waLink } from "@/lib/format";
import site from "@/lib/site.json";

/** Public shell. The page colour world is kept on <html> by WorldSync, so header and page follow the division.
 *  Public pages get the website header and footer; the signed-in account gets the app navigation (PublicNav). */
export default async function PublicShell({ children }) {
  const [s, work, posts, faqs] = await Promise.all([getSettings(), getPortfolio(), getPosts(), getFaqs()]);
  // Sections with nothing published are left out of the menus until they have content.
  const hide = [!work.length && "/portfolio", !posts.length && "/insights", !faqs.length && "/faq"].filter(Boolean);
  const contact = {
    whatsapp: waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry."),
    phones: s.phones || [],
    email: s.email,
    hours: s.hoursText || site.company.hours || [],
    social: s.social || {},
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
      <PublicNav hide={hide} contact={contact}>
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
      </PublicNav>
    </div>
  );
}
