import { json, staffGuard } from "@/lib/api";
import { loadFeedback } from "@/lib/marketing-page";

export const dynamic = "force-dynamic";

/** What customers said, for the app: the same rows as /admin/customers/feedback. */
export async function GET() {
  const g = await staffGuard("customers:view");
  return g.error || json(await loadFeedback(g.staff));
}
