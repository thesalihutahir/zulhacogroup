import { Suspense } from "react";
import { headers } from "next/headers";
import ClientNav from "@/components/shell/ClientNav";
import LiveUpdates from "@/components/live/LiveUpdates";
import { PageFrame } from "@/components/shell/SlideFrame";
import AttributionCapture from "@/components/site/AttributionCapture";
import { WorldSync } from "@/components/theme/WorldSync";
import { divisionOfHost } from "@/lib/core/division-address.js";
import { accountHolder } from "@/lib/account-data";

export const dynamic = "force-dynamic";

/** The customer's own pages: their account, their quotes and invoices, paying, and the request form. Signed in, they
 *  all sit in the account frame with its side menu. Opened from a link without signing in, they stand alone. The
 *  public website's header and menu never show here. */
export default async function ClientLayout({ children }) {
  const me = await accountHolder(),
    h = await headers(),
    away = !!divisionOfHost(h.get("x-forwarded-host") || h.get("host") || "");
  return (
    <div className="min-h-dvh bg-canvas print:bg-white">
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
      {me ? (
        <ClientNav away={away} me={{ name: me.name, photo: me.photo }}>
          <LiveUpdates side="customer" />
          {children}
        </ClientNav>
      ) : (
        <PageFrame>{children}</PageFrame>
      )}
    </div>
  );
}
