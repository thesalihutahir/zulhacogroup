import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { REQUEST_STATUS, ORDER_STATUS } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { fmtDate } from "@/lib/format";
import { customerId } from "@/lib/customers";
import { outstandingMinor } from "@/lib/core/invoice.js";

export const JOB_STEPS = ["Sent", "Quoted", "In progress", "Ready", "Done"];
const INV = { issued: "Unpaid", part_paid: "Part paid", paid: "Paid", void: "Void" };
const day = (ms) => (ms ? fmtDate(ms).split(",")[0] : "");

function stageOf(r, q, o) {
  if (o) {
    if (o.status === "completed") return 4;
    if (["ready", "delivered"].includes(o.status)) return 3;
    return 2;
  }
  return q ? 1 : 0;
}

/**
 * Everything tied to a customer's verified email, shaped for the account screens.
 * A "job" is one request with its latest quote and its order merged in.
 */
export async function loadAccount(me) {
  const by = (c) => db().collection(c).where("customerEmail", "==", me.email).get();
  const [rs, os, qs, is, cd] = await Promise.all([
    by("requests"),
    by("orders"),
    by("quotes"),
    by("invoices"),
    db().collection("customers").doc(customerId(me.email)).get(),
  ]);
  const now = Date.now();
  const orders = os.docs.map(snap);
  const orderOf = Object.fromEntries(orders.map((o) => [o.requestId, o]));
  const quotes = qs.docs.map(snap).filter((q) => ["sent", "accepted", "rejected", "expired"].includes(q.status));
  const quoteOf = {};
  for (const q of quotes) {
    const cur = quoteOf[q.requestId];
    if (!cur || (q.version || 0) > (cur.version || 0)) quoteOf[q.requestId] = q;
  }

  const jobs = rs.docs
    .map(snap)
    .sort((a, b) => b.createdMs - a.createdMs)
    .map((r) => {
      const o = orderOf[r.id],
        q = quoteOf[r.id];
      const closed = o ? ["completed", "cancelled"].includes(o.status) : ["lost", "closed"].includes(r.status);
      const quoteOpen = !!q && q.status === "sent" && (!q.validUntil || q.validUntil > now);
      return {
        id: r.id,
        ref: r.ref,
        division: r.division,
        divisionLabel: r.divisionLabel || "",
        title: r.serviceTitle || r.divisionLabel || "Request",
        date: day(r.createdMs),
        status: o ? ORDER_STATUS[o.status] || o.status : REQUEST_STATUS[r.status] || r.status,
        tone: o ? statusTone("order", o.status) : statusTone("request", r.status),
        stage: stageOf(r, q, o),
        stopped: o ? o.status === "cancelled" : ["lost", "closed"].includes(r.status),
        state: closed ? "done" : "open",
        total: o?.total ?? q?.total ?? null,
        quote: q
          ? {
              id: q.id,
              version: q.version,
              total: q.total,
              open: quoteOpen,
              validUntil: q.validUntil ? day(q.validUntil) : "",
            }
          : null,
        proof: o?.status === "proof_sent",
        due: o?.dueDate || "",
      };
    });

  const invoices = is.docs
    .map(snap)
    .filter((i) => i.status !== "void")
    .sort((a, b) => (b.createdMs || 0) - (a.createdMs || 0))
    .map((i) => ({
      id: i.id,
      number: i.number,
      ref: i.ref,
      division: i.division,
      total: i.total,
      outstanding: outstandingMinor(i) / 100,
      status: INV[i.status] || i.status,
      tone: statusTone("invoice", i.status),
      date: day(i.createdMs),
      due: i.dueDate || "",
    }));

  const todo = [
    ...jobs.filter((j) => j.quote?.open).map((j) => ({ kind: "quote", key: `q-${j.id}`, job: j })),
    ...jobs.filter((j) => j.proof).map((j) => ({ kind: "proof", key: `p-${j.id}`, job: j })),
    ...invoices.filter((i) => i.outstanding > 0).map((i) => ({ kind: "invoice", key: `i-${i.id}`, invoice: i })),
  ];
  const c = cd.exists ? cd.data() : {};
  return { name: c.name || "", photo: c.photo || c.googlePhoto || null, jobs, invoices, todo };
}
