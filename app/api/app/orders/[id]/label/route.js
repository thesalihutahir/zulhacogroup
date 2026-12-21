import { json, bad, staffGuard } from "@/lib/api";
import { loadJobLabel } from "@/lib/doc-pages";

export const dynamic = "force-dynamic";

/** A job label for the app; the app draws the QR code from `url`. */
export async function GET(req, { params }) {
  const g = await staffGuard("orders:view");
  if (g.error) return g.error;
  const l = await loadJobLabel(g.staff, (await params).id);
  if (l.missing) return bad("Order not found", 404);
  return json(l);
}
