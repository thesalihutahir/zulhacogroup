import Link from "next/link";
import { Suspense } from "react";
import site from "@/lib/site.json";
import { getSettings } from "@/lib/settings";
import { getPortfolio, getPosts, getFaqs } from "@/lib/content";
import PublicNav from "./PublicNav";
import WorldLogo from "./WorldLogo";
import RevealOnScroll from "@/components/site/RevealOnScroll";
import AttributionCapture from "@/components/site/AttributionCapture";
import { WorldSync } from "@/components/theme/WorldSync";
import { Icon } from "@/components/ui/core";
import { waLink } from "@/lib/format";

async function Footer({ hide }) {
  const s = await getSettings(),
    c = site.company;
  return (
    <footer className="bg-band text-on-band print:hidden">
      <div className="wrap grid gap-10 py-12 lg:grid-cols-[1.2fr_1fr_1fr] lg:py-16">
        <div>
          <WorldLogo className="h-12" />
          <p className="mt-4 max-w-xs text-lg font-medium leading-snug">{c.tagline}</p>
          <p className="mt-2 text-sm text-on-band/70">{(c.hours || []).join(" · ")}</p>
        </div>
        <nav aria-label="Divisions" className="grid content-start gap-2">
          {site.divisions.map((d) => (
            <Link key={d.slug} href={`/divisions/${d.slug}`} className="w-fit font-medium no-underline hover:underline">
              {d.name}
            </Link>
          ))}
        </nav>
        <div className="grid content-start gap-2 text-sm text-on-band/80">
          <a href={`tel:${(s.phones || [])[0]}`} className="flex items-center gap-2 no-underline hover:underline">
            <Icon name="phone" size={16} />
            {(s.phones || []).join(" · ")}
          </a>
          <a href={`mailto:${s.email}`} className="flex items-center gap-2 no-underline hover:underline">
            <Icon name="mail" size={16} />
            {s.email}
          </a>
          <p className="flex items-start gap-2">
            <Icon name="map" size={16} className="mt-1" />
            {s.address}
          </p>
        </div>
      </div>
      <div className="wrap flex flex-col gap-3 border-t border-on-band/15 py-5 text-sm text-on-band/70 lg:flex-row lg:justify-between">
        <p className="flex flex-wrap gap-x-5 gap-y-1">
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
              <Link key={h} href={h} className="no-underline hover:underline">
                {l}
              </Link>
            ))}
        </p>
        <p>
          © {new Date().getFullYear()} {c.legal} · {c.rc}
        </p>
      </div>
    </footer>
  );
}

/** Public shell. The page colour world is kept on <html> by WorldSync, so header, footer and page all follow the division. */
export default async function PublicShell({ children }) {
  const [s, work, posts, faqs] = await Promise.all([getSettings(), getPortfolio(), getPosts(), getFaqs()]);
  // Sections with nothing published are left out of the menus until they have content.
  const hide = [!work.length && "/portfolio", !posts.length && "/insights", !faqs.length && "/faq"].filter(Boolean);
  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only z-[60] rounded-xl bg-fg px-4 py-2 text-page focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <Suspense fallback={null}>
        <WorldSync />
      </Suspense>
      <PublicNav hide={hide} />
      <RevealOnScroll />
      <AttributionCapture />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <div className="with-tabbar">
        <Footer hide={hide} />
      </div>
      <a
        href={waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.")}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="above-tabbar print:hidden fixed right-4 z-30 grid h-12 w-12 place-items-center rounded-full bg-primary text-on-primary shadow-lg transition hover:bg-primary-hover active:scale-95"
      >
        <Icon name="whatsapp" size={24} />
      </a>
    </div>
  );
}
