import { json, bad, staffGuard, loadRequest } from "@/lib/api";
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { FORM_FIELDS } from "@/lib/forms";
import { REQUEST_STATUS } from "@/lib/constants";
import { requestRow } from "@/lib/core/app-shape.js";

export const dynamic = "force-dynamic";

/** One request for the app: contact, the customer's answers, history and messages. Quotes and files stay on the web page. */
export async function GET(_req, { params }) {
  const g = await staffGuard("requests:view");
  if (g.error) return g.error;
  const { id } = await params;
  const r = await loadRequest(id);
  if (!r || !can(g.staff, "requests:view", r.division)) return bad("Not found", 404);
  const ms = await db().collection("requests").doc(id).collection("messages").get();
  const fields = FORM_FIELDS[r.division] || [];
  const label = (k) => fields.find((f) => f.key === k)?.label || (k === "notes" ? "Notes" : k);
  return json({
    ...requestRow(r),
    email: r.contact?.email || "",
    organisation: r.contact?.organisation || "",
    city: r.city || "",
    answers: Object.entries(r.answers || {})
      .filter(([, v]) => v !== null && v !== "" && typeof v !== "object")
      .map(([k, v]) => ({ label: label(k), value: String(v) })),
    history: [...(r.history || [])].reverse().map((h) => ({ at: h.at, by: h.by, to: h.to, note: h.note || "" })),
    messages: ms.docs
      .map(snap)
      .sort((a, b) => a.at - b.at)
      .map((m) => ({
        at: m.at,
        from: m.from,
        by: m.authorName || "",
        text: m.body || "",
        internal: m.visibility === "internal",
      })),
    canEdit: can(g.staff, "requests:edit", r.division),
    statusOptions: Object.entries(REQUEST_STATUS).map(([value, label]) => ({ value, label })),
  });
}
