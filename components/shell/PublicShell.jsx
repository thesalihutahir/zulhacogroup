import Link from "next/link";
import site from "@/lib/site.json";
import { getSettings } from "@/lib/settings";
import PublicNav from "./PublicNav";
import RevealOnScroll from "@/components/site/RevealOnScroll";
import AttributionCapture from "@/components/site/AttributionCapture";
import InstallButton from "@/components/site/InstallButton";
import { waLink } from "@/components/ui";

async function Footer() {
  const s = await getSettings(), c = site.company;
  return (
    <footer className="border-t border-line print:hidden">
      <div className="wrap flex flex-col gap-6 py-10 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4"><img src="/brand/logo-group.svg" alt="Zulhaco Group" className="h-10 w-auto" /><p className="text-sm text-muted">{c.tagline}</p></div>
        <nav aria-label="Divisions" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">{site.divisions.map((d) => <Link key={d.slug} href={`/divisions/${d.slug}`} className="no-underline hover:underline">{d.name.replace("Zulhaco ", "")}</Link>)}</nav>
      </div>
      <div className="wrap flex flex-col gap-2 border-t border-line py-5 text-sm text-muted lg:flex-row lg:justify-between">
        <p>{s.address} · {(s.phones || [])[0]} · {s.email}</p>
        <p className="flex flex-wrap gap-x-4"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/cookies">Cookies</Link><Link href="/faq">FAQ</Link><Link href="/careers">Careers</Link><InstallButton /><span>© {new Date().getFullYear()} {c.legal} · {c.rc}</span></p>
      </div>
    </footer>
  );
}

/** Public shell: phone bottom bar, tablet rail, desktop top bar. */
export default async function PublicShell({ children }) {
  const s = await getSettings();
  return (
    <div className="min-h-screen sm:pl-[84px] lg:pl-0 print:pl-0">
      <PublicNav />
      <RevealOnScroll />
      <AttributionCapture />
      <main className="pb-[84px] sm:pb-0">{children}</main>
      <div className="pb-[84px] sm:pb-0"><Footer /></div>
      <a href={waLink(s.whatsapp, "Hello Zulhaco, I'd like to make an enquiry.")} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp"
        className="print:hidden fixed bottom-[96px] right-4 z-30 grid h-12 w-12 place-items-center rounded-full bg-primary text-on-primary shadow-lg transition active:scale-95 sm:bottom-6"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20l1.3-4.2A8 8 0 1112 20a8 8 0 01-3.6-.9zM9 9c0 3 3 6 6 6l1.2-1.4-2.2-1.2-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1.2-2.2z" /></svg></a>
    </div>
  );
}
