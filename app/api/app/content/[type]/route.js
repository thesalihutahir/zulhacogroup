import { json, bad, staffGuard } from "@/lib/api";
import { loadContentList } from "@/lib/content-page";
import { loadWorkList } from "@/lib/work-page";

export const dynamic = "force-dynamic";

/** A content type's list for the app (services, portfolio, insights, FAQs), as the website shows it. */
export async function GET(req, { params }) {
  const g = await staffGuard("content:edit");
  if (g.error) return g.error;
  const { type } = await params;
  const list = type === "portfolio" ? await loadWorkList(g.staff) : await loadContentList(type);
  return list ? json(list) : bad("Not found", 404);
}
