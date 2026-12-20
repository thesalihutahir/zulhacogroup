import { json, bad, staffGuard } from "@/lib/api";
import { loadContentList } from "@/lib/content-page";

export const dynamic = "force-dynamic";

/** A content type's list for the app (services, portfolio, insights, FAQs), as the website shows it. */
export async function GET(req, { params }) {
  const g = await staffGuard("content:edit");
  if (g.error) return g.error;
  const list = await loadContentList((await params).type);
  return list ? json(list) : bad("Not found", 404);
}
