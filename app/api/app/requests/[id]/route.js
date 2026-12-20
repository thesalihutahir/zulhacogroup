import { json, bad, staffGuard } from "@/lib/api";
import { loadRequestPage } from "@/lib/request-page";
import { REQUEST_STATUS, ARTWORK_STATUS, QUOTE_STATUS } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { requestRow } from "@/lib/core/app-shape.js";
import { pricingRules } from "@/lib/core/pricing.js";

export const dynamic = "force-dynamic";

const msgKind = (m) => (m.visibility === "internal" ? "internal note" : m.from === "customer" ? "customer" : "sent to customer");

/** One request for the app: everything the website's request page shows (lib/request-page.js), ready to draw. */
export async function GET(_req, { params }) {
  const g = await staffGuard("requests:view");
  if (g.error) return g.error;
  const { id } = await params;
  const p = await loadRequestPage(g.staff, id);
  if (!p) return bad("Not found", 404);
  const { r } = p;
  const answers = Object.entries(r.answers || {})
    .filter(([, v]) => v !== null && v !== "" && v !== undefined && typeof v !== "object")
    .map(([k, v]) => ({ label: p.label(k), value: String(v) }));
  const details = [
    ...answers,
    ...(r.artworkStatus ? [{ label: "Artwork", value: ARTWORK_STATUS[r.artworkStatus] || r.artworkStatus }] : []),
    ...(r.deadline ? [{ label: "Needed by", value: r.deadline }] : []),
    ...(r.delivery ? [{ label: "Delivery", value: r.delivery }] : []),
  ];
  return json({
    ...requestRow(r),
    email: r.contact?.email || "",
    organisation: r.contact?.organisation || "",
    city: r.city || "",
    statusLabel: REQUEST_STATUS[r.status] || r.status,
    statusTone: statusTone("request", r.status),
    assignedTo: r.assignedTo || "",
    order: p.order ? { id: p.order.id, ref: p.order.ref } : null,
    details,
    answers, // read by app builds before Build 4
    files: p.files.map((f) => ({
      id: f.id,
      name: f.name,
      status: f.status,
      tone: statusTone("file", f.status),
      source: f.source,
      shared: f.visibility === "customer",
    })),
    messages: p.messages.map((m) => ({
      at: m.at,
      from: m.from,
      by: m.authorName || "",
      text: m.body || "",
      internal: m.visibility === "internal",
      kind: msgKind(m),
    })),
    history: [...(r.history || [])].reverse().map((h) => ({
      at: h.at,
      by: h.by,
      to: h.to,
      toLabel: h.to ? REQUEST_STATUS[h.to] || h.to : "",
      note: h.note || "",
    })),
    canEdit: p.canWrite,
    staffList: p.staffList,
    statusOptions: Object.entries(REQUEST_STATUS).map(([value, label]) => ({ value, label })),
    quotesShown: p.showQuotes,
    canCreateQuote: p.canCreateQuote,
    tierLimit: p.tierLimit,
    quoteValidDays: pricingRules(p.pricingRules).quoteValidDays,
    quotes: p.quotes.map((q) => ({
      id: q.id,
      version: q.version,
      total: q.total,
      status: q.status,
      statusLabel: QUOTE_STATUS[q.status] || q.status,
      tone: statusTone("quote", q.status),
      createdByName: q.createdByName || "",
      approvals: (q.approvals || []).map((a) => ({ name: a.name })),
      approvedByName: q.approvedByName || "",
      overrideNeed: q.overrideNeed || "none",
      overrideReason: q.overrideReason || "",
      notes: q.notes || "",
      validDays: q.validDays || null,
      items: (q.items || []).map((i) => ({
        description: i.description,
        qty: i.qty,
        unitPrice: i.unitPrice,
        ...(i.listUnitPrice !== undefined ? { listUnitPrice: i.listUnitPrice, floorUnitPrice: i.floorUnitPrice } : {}),
        ...(i.priceItemId ? { priceItemId: i.priceItemId, options: i.options || [], urgent: !!i.urgent } : {}),
        ...(i.kind ? { kind: i.kind } : {}),
      })),
    })),
    priceList: p.priceList.map((x) => ({
      id: x.id,
      name: x.name,
      unit: x.unit || "",
      minQty: x.minQty || 0,
      options: (x.options || []).map((o) => ({ label: o.label, costPerUnit: o.costPerUnit })),
    })),
  });
}
