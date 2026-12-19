import { Suspense } from "react";
import { getSettings } from "@/lib/settings";
import { getPortfolio, getPosts, getFaqs } from "@/lib/content";
import PublicNav from "./PublicNav";
import AttributionCapture from "@/components/site/AttributionCapture";
import { WorldSync } from "@/components/theme/WorldSync";
import { waLink } from "@/lib/format";

/** Public shell. The page colour world is kept on <html> by WorldSync, so header and page follow the division. There is no footer: company details live on the Contact page. */
export default async function PublicShell({ children }) {
  const [s, work, posts, faqs] = await Promise.all([getSettings(), getPortfolio(), getPosts(), getFaqs()]);
  // Sections with nothing published are left out of the menus until they have content.
  const hide = [!work.length && "/portfolio", !posts.length && "/insights", !faqs.length && "/faq"].filter(Boolean);
  const contact = { whatsapp: waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.") };
  return (
    <div className="min-h-screen bg-canvas pb-[calc(80px+env(safe-area-inset-bottom))] [--tabbar:80px] lg:pb-0 lg:[--tabbar:0px]">
      <a
        href="#main"
        className="sr-only z-[60] rounded-full bg-fg px-4 py-2 text-page focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <Suspense fallback={null}>
        <WorldSync />
      </Suspense>
      <PublicNav hide={hide} contact={contact} />
      <AttributionCapture />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
    </div>
  );
}
