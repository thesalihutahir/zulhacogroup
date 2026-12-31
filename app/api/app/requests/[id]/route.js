import { json, bad, staffGuard } from "@/lib/api";
import { loadJobPage } from "@/lib/job-page";
import { orderForApp } from "@/lib/app-order";
import { REQUEST_STATUS, ARTWORK_STATUS, QUOTE_STATUS } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { requestRow } from "@/lib/core/app-shape.js";
import { pricingRules, smallest } from "@/lib/core/pricing.js";
import { shortDay } from "@/lib/core/jobs-list.js";
import { shapeChat } from "@/lib/chat";
import { chatPreview } from "@/lib/core/chat.js";
import { naira } from "@/lib/format";

export const dynamic = "force-dynamic";

const msgKind = (m) =>
  m.visibility === "internal" ? "internal note" : m.from === "customer" ? "customer" : "sent to customer";

/** The latest proof as the Design step shows it: a picture when it is one, when it was sent, and the last reply. */
function proofForApp({ proofs, order, messages }) {
  const last = proofs[proofs.length - 1],
    reply = [...messages].reverse().find((m) => m.from === "customer"),
    clean = last?.status === "clean";
  return {
    count: proofs.length,
    file: clean ? last.id : null,
    picture: clean && /\.(png|jpe?g|webp|gif)$/i.test(last.name),
    sentAt: (order?.history || []).filter((h) => h.to === "proof_sent").pop()?.at || null,
    reply: reply ? { at: reply.at, text: chatPreview(reply) } : null,
  };
}

/** One job for the app: everything the website's job page shows (lib/job-page.js), ready to draw. The request
 *  fields stay where older app builds read them; `job` holds the steps, the Now card and the order. */
export async function GET(_req, { params }) {
  const g = await staffGuard(null); // the loader checks requests:view, or orders:view once the job has an order
  if (g.error) return g.error;
  const { id } = await params;
  const p = await loadJobPage(g.staff, id);
  if (!p) return bad("Not found", 404);
  const { r, order, orderPage: op, step, steps, can: may } = p;
  const openInvoice = op?.invoices.find((i) => ["issued", "part_paid"].includes(i.status));
  const answers = Object.entries(r.answers || {})
    .filter(([, v]) => v !== null && v !== "" && v !== undefined && typeof v !== "object")
    .map(([k, v]) => ({ label: p.label(k), value: String(v) }));
  const details = [
    ...answers,
    ...(r.artworkStatus ? [{ label: "Artwork", value: ARTWORK_STATUS[r.artworkStatus] || r.artworkStatus }] : []),
    ...(order?.dueDate || r.deadline ? [{ label: "Needed by", value: shortDay(order?.dueDate || r.deadline) }] : []),
    {
      label: "How they get it",
      value: `${(order?.delivery?.method || r.delivery) === "collection" ? "They collect it" : "We deliver it"}${
        order?.delivery?.address ? ` · ${order.delivery.address}` : ""
      }`,
    },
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
      kind: f.kind || "file",
      // How the job page describes it: a proof, from the client, or from staff (and shared with the client)
      who: `${f.kind === "proof" ? "proof" : f.source === "customer" ? "from the client" : "from staff"}${
        f.visibility === "customer" && f.source !== "customer" ? " · shared" : ""
      }${f.unscanned ? " · not virus-scanned" : ""}`,
      unscanned: !!f.unscanned,
    })),
    messages: p.messages.map((m) => ({
      at: m.at,
      from: m.from,
      by: m.authorName || "",
      text: chatPreview(m), // app builds before the live chat; newer ones read `chat`
      internal: m.visibility === "internal",
      kind: msgKind(m),
      who: m.visibility === "internal" ? "team note" : m.from === "customer" ? "client" : "sent to client",
    })),
    chat: shapeChat(p.messages, p.files, "staff"),
    history: [...(r.history || [])].reverse().map((h) => ({
      at: h.at,
      by: h.by,
      to: h.to,
      toLabel: h.to ? REQUEST_STATUS[h.to] || h.to : "",
      note: h.note || "",
    })),
    canEdit: p.canWrite,
    job: {
      step: step.step,
      index: step.index,
      stopped: step.stopped,
      held: step.held,
      steps: steps.map((s) => s.label),
      badge: step.stopped
        ? { label: order ? "Cancelled" : REQUEST_STATUS[r.status] || r.status, tone: "danger" }
        : step.held
          ? { label: "On hold", tone: "warning" }
          : { label: steps[step.index]?.label || "", tone: "info" },
      team: `Sales: ${r.assignedName || "not assigned yet"}${
        order ? ` · Production: ${order.productionAssigned ? order.assignedName : "after payment"}` : ""
      }`,
      owed: p.owed,
      what: order?.summary || r.summary || r.serviceTitle || r.divisionLabel || "",
      dueLabel: shortDay(order?.dueDate || r.deadline || ""),
      assisted: !!r.assisted,
      startAmount: order && !order.paid ? p.startAmount : 0,
      // The price the customer is deciding on, with the WhatsApp message that carries its link
      quoteOut: p.quoteOut && {
        id: p.quoteOut.id,
        total: p.quoteOut.total,
        phone: p.quoteOut.phone,
        message: p.quoteOut.link
          ? `Hello ${p.quoteOut.name}, your price from Zulhaco for ${p.quoteOut.what} is ${naira(p.quoteOut.total)}. See it here: ${p.quoteOut.link}`
          : "",
      },
      proofs: p.proofs.length,
      proof: proofForApp(p),
      ref: order?.ref || r.ref,
      orderNo: order?.ref || "",
      frontDesk: r.assignedName || "",
      production: order?.productionAssigned ? order.assignedName : "",
      delivery: {
        method: order?.delivery?.method || r.delivery || "delivery",
        address: order?.delivery?.address || "",
      },
      can: may,
      order: order
        ? { id: order.id, status: order.status, debt: !!order.debt, closedHow: order.closedHow || null }
        : null,
      invoice: openInvoice ? { number: openInvoice.number, total: openInvoice.total } : null,
      showQuotes: !!p.showQuotes && (["request", "quote"].includes(step.step) || !order),
      orderPage: op ? orderForApp(op) : null,
      history: p.history.map((h) => ({ at: h.at, by: h.by || "", label: h.label || "", note: h.note || "" })),
      startTab: step.step === "design" && p.messages.length ? "chat" : "details",
    },
    staffList: p.staffList,
    statusOptions: Object.entries(REQUEST_STATUS).map(([value, label]) => ({ value, label })),
    quotesShown: p.showQuotes,
    canCreateQuote: p.canCreateQuote,
    tierLimit: p.tierLimit,
    quoteValidDays: pricingRules(p.pricingRules).quoteValidDays,
    asked: p.canCreateQuote ? p.asked : null, // the first price's line, shaped like a quote's items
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
      declined: q.status === "draft" && q.declined ? { by: q.declined.by, reason: q.declined.reason } : null,
      notes: q.notes || "",
      validDays: q.validDays || null,
      items: (q.items || []).map((i) => ({
        description: i.description,
        qty: i.qty,
        unitPrice: i.unitPrice,
        ...(i.listUnitPrice !== undefined ? { listUnitPrice: i.listUnitPrice, floorUnitPrice: i.floorUnitPrice } : {}),
        ...(i.priceItemId ? { priceItemId: i.priceItemId, options: i.options || [], urgent: !!i.urgent } : {}),
        ...(i.size ? { size: i.size } : {}),
        ...(i.kind ? { kind: i.kind } : {}),
      })),
    })),
    priceList: p.priceList.map((x) => ({
      id: x.id,
      name: x.name,
      sold: x.sold,
      minQty: x.sold === "size" ? 0 : smallest(x),
      options: x.options.map((o) => ({ label: o.label, price: o.price })),
    })),
  });
}
