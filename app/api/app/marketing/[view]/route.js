import QRCode from "qrcode";
import { json, bad, staffGuard } from "@/lib/api";
import {
  marketingTabs,
  loadMarketingOverview,
  loadCampaignsView,
  loadFeedback,
  loadCalendar,
  loadSeo,
  loadBroadcastsView,
} from "@/lib/marketing-page";

export const dynamic = "force-dynamic";

const VIEWS = {
  overview: ["marketing:view", (s) => loadMarketingOverview(s)],
  campaigns: ["marketing:campaigns", (s) => loadCampaignsView(s)],
  testimonials: ["marketing:testimonials", (s) => loadFeedback(s)],
  calendar: ["marketing:view", () => loadCalendar()],
  seo: ["marketing:seo", () => loadSeo()],
  broadcasts: ["marketing:broadcast", () => loadBroadcastsView()],
};

/** One Marketing tab for the app, with the tabs the person may use.
 *  campaigns?qr=CODE returns the printable flyer QR code (SVG) for that campaign. */
export async function GET(req, { params }) {
  const { view } = await params;
  const v = VIEWS[view];
  if (!v) return bad("Not found.", 404);
  const g = await staffGuard(v[0]);
  if (g.error) return g.error;
  const tabs = await marketingTabs(g.staff);
  if (!tabs) return bad("Marketing is switched off.", 404);
  const data = await v[1](g.staff);
  const qr = view === "campaigns" ? new URL(req.url).searchParams.get("qr") : null;
  if (qr) {
    const c = data.campaigns.find((x) => x.code === qr);
    if (!c) return bad("Not found.", 404);
    const svg = await QRCode.toString(c.flyer, {
      type: "svg",
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#0C1D32", light: "#FFFFFF" },
    });
    return json({ svg, fileName: `qr-${c.code}.svg` });
  }
  return json({ ...data, tabs });
}
