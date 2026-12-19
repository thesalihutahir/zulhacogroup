import Link from "next/link";
import { Suspense } from "react";
import site from "@/lib/site.json";
import { getSettings } from "@/lib/settings";
import { getPortfolio, getPosts, getFaqs } from "@/lib/content";
import PublicNav from "./PublicNav";
import AttributionCapture from "@/components/site/AttributionCapture";
import { WorldSync } from "@/components/theme/WorldSync";
import { Icon } from "@/components/ui/core";
import { waLink } from "@/lib/format";

async function Footer({ hide }) {
  const s = await getSettings(),
    c = site.company;
  return (
    <footer className="print:hidden">
      <div className="wrap grid gap-6 border-t border-line/70 py-8 text-sm text-muted lg:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-semibold text-fg">{c.tagline}</p>
          <p className="mt-1">
            {c.legal} · {c.rc}
          </p>
          <p className="mt-1">{(c.hours || []).join(" · ")}</p>
        </div>
        <div className="grid content-start gap-1.5">
          <a href={`tel:${(s.phones || [])[0]}`} className="flex w-fit items-center gap-2 no-underline hover:text-fg">
            <Icon name="phone" size={15} />
            {(s.phones || []).join(" · ")}
          </a>
          <a href={`mailto:${s.email}`} className="flex w-fit items-center gap-2 no-underline hover:text-fg">
            <Icon name="mail" size={15} />
            {s.email}
          </a>
          <p className="flex items-start gap-2">
            <Icon name="map" size={15} className="mt-1" />
            {s.address}
          </p>
        </div>
        <nav aria-label="Legal and company" className="flex flex-wrap content-start gap-x-4 gap-y-1.5">
          {[
            ["/about", "About"],
            ["/careers", "Careers"],
            ["/faq", "FAQ"],
            ["/privacy", "Privacy"],
            ["/terms", "Terms"],
            ["/cookies", "Cookies"],
          ]
            .filter(([h]) => !hide.includes(h))
            .map(([h, l]) => (
              <Link key={h} href={h} className="no-underline hover:text-fg">
                {l}
              </Link>
            ))}
        </nav>
      </div>
    </footer>
  );
}

/** Public shell. The page colour world is kept on <html> by WorldSync, so header, footer and page all follow the division. */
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
      <Footer hide={hide} />
    </div>
  );
}
