"use client";
import { usePathname } from "next/navigation";
import { useWorld } from "@/components/theme/WorldSync";
import { worldFromUrl, DIVISION_SHORT } from "@/lib/world";
import { SiteHeader, SiteFooter } from "./SiteChrome";

/** The public website's header and footer around every public page. The signed-in account has its own frame (ClientNav).
 *  `quote`: where "Request a quote" leads for each division, and for the group. `hide`: sections with nothing published. */
export default function PublicNav({ hide = [], contact, quote, children }) {
  const path = usePathname() || "/";
  const world = useWorld(worldFromUrl(path)) || null;
  const div = world && DIVISION_SHORT[world] ? world : null;
  return (
    <div className="site-web flex min-h-screen flex-col bg-page">
      <SiteHeader path={path} div={div} hide={hide} quote={quote} />
      <div className="flex-1">{children}</div>
      <SiteFooter hide={hide} hours={contact?.hours} phones={contact?.phones} email={contact?.email} />
    </div>
  );
}
