import { json, bad, staffGuard } from "@/lib/api";
import { loadContentItem, contentDivisionOptions } from "@/lib/content-page";
import { loadWorkItem } from "@/lib/work-page";

export const dynamic = "force-dynamic";

/** One content item (or "new") for the app's editor: the fields to show, the saved values and publishing rights.
 *  Saves with POST /api/admin/content/{type}, as on the website. */
export async function GET(req, { params }) {
  const g = await staffGuard("content:edit");
  if (g.error) return g.error;
  const { type, id } = await params;
  const d = await loadContentItem(g.staff, type, id);
  if (!d) return bad("Not found", 404);
  const work = type === "portfolio" ? await loadWorkItem(g.staff, id) : undefined;
  if (work === null) return bad("Not found", 404);
  const { createdAt, updatedAt, ...initial } = d.initial;
  return json({
    label: d.schema.label,
    fields: d.schema.fields,
    initial: { ...initial, date: d.initial.date ? new Date(d.initial.date).toISOString().slice(0, 10) : "" },
    canPublish: d.canPublish,
    divisionOptions: contentDivisionOptions(),
    work, // finished work has its own editor; the fields above keep older versions of the app working
  });
}
