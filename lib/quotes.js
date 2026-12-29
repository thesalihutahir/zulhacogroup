import "server-only";
// Quotes: working out the lines, saving, sending and accepting. Used by the quote editor's route and the front desk sale.
import { z } from "zod";
import { db, FieldValue } from "./firebase-admin";
import { trackUrl } from "./api";
import { price, overrideNeeded } from "./core/pricing.js";
import { itemsSummary } from "./core/jobs-list.js";
import { billAccepted } from "./orders";
import { pushToCustomer } from "./push";
import { sendLetter } from "./email";
import { quoteReady } from "./core/email-letters.js";
import { dayOf } from "./doc-parts";
import { naira } from "./format";

export const quoteItem = z.object({
  description: z.string().min(1).max(300),
  qty: z.number().positive().max(1e6),
  unitPrice: z.number().min(-1e9).max(1e9),
  // A line priced from the price list: the server works out its list and lowest price again from these.
  priceItemId: z.string().max(60).optional(),
  options: z.array(z.number().int().min(0).max(19)).max(20).optional(),
  urgent: z.boolean().optional(),
  size: z.object({ w: z.number().positive().max(1000), h: z.number().positive().max(1000) }).optional(), // in feet
  kind: z.enum(["job", "design"]).optional(),
});

/** Add each list-priced line's list and lowest unit price, worked out here (never trusted from the browser). */
export async function checkLines(items, rules) {
  const ids = [...new Set(items.map((i) => i.priceItemId).filter(Boolean))];
  const docs = Object.fromEntries(
    (await Promise.all(ids.map((id) => db().collection("priceItems").doc(id).get())))
      .filter((d) => d.exists)
      .map((d) => [d.id, d.data()])
  );
  return items.map((l) => {
    const out = { description: l.description, qty: l.qty, unitPrice: l.unitPrice };
    if (l.kind === "design") {
      out.kind = "design";
      out.listUnitPrice = out.floorUnitPrice = rules.designMin;
    } else if (l.priceItemId && docs[l.priceItemId]) {
      const p = price(docs[l.priceItemId], l.qty, {
        options: l.options || [],
        urgent: !!l.urgent,
        size: l.size,
        rules,
      });
      Object.assign(out, {
        priceItemId: l.priceItemId,
        options: l.options || [],
        urgent: !!l.urgent,
        ...(l.size ? { size: l.size } : {}),
        listUnitPrice: p.unitPrice,
        floorUnitPrice: p.floorUnit,
      });
    }
    if (out.listUnitPrice !== undefined) out.override = overrideNeeded(out);
    return out;
  });
}

/** Store a new version of a job's quote. fields: { items, total, status, ... }. Returns it with its id. */
export async function createQuote(r, staff, fields) {
  const prev = await db().collection("quotes").where("requestId", "==", r.id).get();
  const ref = db().collection("quotes").doc();
  const q = {
    requestId: r.id,
    ref: r.ref,
    division: r.division,
    customerEmail: r.customerEmail,
    version: prev.size + 1,
    ...fields,
    createdBy: staff.uid,
    createdByName: staff.name || staff.email,
    createdAt: FieldValue.serverTimestamp(),
  };
  await ref.set(q);
  return { ...q, id: ref.id };
}

/** Send a quote to the client: older sent versions are replaced, the request is marked Quoted, the client is told. */
export async function deliver(q, r, staff) {
  const now = Date.now();
  const old = await db().collection("quotes").where("requestId", "==", r.id).get();
  const batch = db().batch();
  old.docs.forEach((d) => {
    if (d.id !== q.id && d.data().status === "sent") batch.update(d.ref, { status: "superseded" });
  });
  batch.update(db().collection("quotes").doc(q.id), {
    status: "sent",
    sentBy: staff.uid,
    sentByName: staff.name || staff.email,
    sentAt: FieldValue.serverTimestamp(),
    validUntil: now + q.validDays * 86400000,
  });
  batch.update(db().collection("requests").doc(r.id), {
    status: "quoted",
    summary: itemsSummary(q.items),
    quoteTotal: q.total,
    ...(r.firstResponseAt ? {} : { firstResponseAt: FieldValue.serverTimestamp(), firstResponseMs: now }),
    history: FieldValue.arrayUnion({
      at: now,
      by: staff.name || staff.email,
      to: "quoted",
      note: `Quote v${q.version} sent (${naira(q.total)})`,
    }),
  });
  await batch.commit();
  await sendLetter({
    to: r.customerEmail,
    event: "quote.sent",
    ...quoteReady({
      division: r.division,
      name: r.contact?.name,
      ref: r.ref,
      items: q.items,
      total: q.total,
      validUntil: dayOf(now + q.validDays * 86400000),
      note: q.notes,
      href: trackUrl(r),
    }),
  });
  await pushToCustomer(r.customerEmail, {
    title: "Your quote is ready",
    body: `${r.ref}: ${naira(q.total)}. Tap to review it.`,
    href: `/account/jobs/${encodeURIComponent(r.ref)}`,
  });
}
/** What a quote adds up to, in naira. */
export const quoteTotal = (items) => Math.round(items.reduce((s, i) => s + i.qty * i.unitPrice, 0) * 100) / 100;

/**
 * The customer said yes in person or by phone: the quote is accepted for them, the order is made and the first bill
 * issued. `full` bills the whole job at once (the front desk), otherwise the deposit rules decide.
 */
export async function acceptForCustomer(q, r, staff, note = "", { full = false, tell = true } = {}) {
  const by = staff.name || staff.email,
    n = String(note || "").slice(0, 300);
  await db()
    .collection("quotes")
    .doc(q.id)
    .update({
      status: "accepted",
      respondedAt: FieldValue.serverTimestamp(),
      acceptedVia: `staff:${by}`,
      acceptedNote: n,
    });
  await db()
    .collection("requests")
    .doc(r.id)
    .update({
      status: "accepted",
      summary: itemsSummary(q.items),
      quoteTotal: q.total,
      history: FieldValue.arrayUnion({
        at: Date.now(),
        by,
        to: "accepted",
        note: `Quote v${q.version} accepted on the customer's behalf. ${n.slice(0, 200)}`.trim(),
      }),
    });
  return billAccepted({ quote: q, request: { ...r, status: "accepted" }, by, full, tell });
}
