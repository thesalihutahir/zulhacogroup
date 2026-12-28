import { z } from "zod";
import { pushToCustomer } from "@/lib/push";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, trackUrl, siteUrl, loadRequest, trackKeyFor } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { issueInvoice, nextNumber } from "@/lib/finance";
import { postJournal, reverseJournal } from "@/lib/ledger";
import * as L from "@/lib/core/ledger.js";
import {
  balanceNet,
  depositNet,
  invoiceStatus,
  addMoney,
  outstandingMinor,
  computeInvoice,
} from "@/lib/core/invoice.js";
import { sendLetter } from "@/lib/email";
import { invoiceSent } from "@/lib/core/email-letters.js";
import { docDate } from "@/lib/doc-parts";
import { audit } from "@/lib/audit";
import { naira, esc } from "@/lib/format";
import { pricingRules } from "@/lib/core/pricing.js";
import { idempotent } from "@/lib/idempotency";

const create = z.object({
  orderId: z.string().min(1),
  kind: z.enum(["deposit", "balance", "full", "custom"]),
  percent: z.number().min(1).max(100).optional(),
  items: z
    .array(
      z.object({
        description: z.string().min(1).max(300),
        qty: z.number().positive().max(1e6),
        unitPrice: z.number().min(0).max(1e12),
      })
    )
    .max(30)
    .optional(),
  dueDate: z.string().max(10).optional().nullable(),
  notes: z.string().max(1000).optional().default(""),
});

async function handlePOST(req) {
  const b = await readJson(req);

  if (b?.action === "create") {
    const p = create.safeParse(b);
    if (!p.success) return bad("Check the invoice details.");
    const od = await db().collection("orders").doc(p.data.orderId).get();
    if (!od.exists) return bad("Order not found", 404);
    const order = snap(od),
      g = await staffGuard("invoices:create", order.division);
    if (g.error) return g.error;
    const s = await getSettings(),
      qd = await db().collection("quotes").doc(order.quoteId).get(),
      quote = qd.exists ? snap(qd) : null;
    const prior = (await db().collection("invoices").where("orderId", "==", order.id).get()).docs.map(snap);
    let items;
    if (p.data.kind === "full") {
      if (!quote) return bad("No quote found for this order.");
      items = quote.items;
    } else if (p.data.kind === "deposit") {
      const pct = p.data.percent ?? s.depositPercent ?? pricingRules(s.pricingRules).depositPct;
      if (!pct) return bad("Enter a deposit percentage.");
      items = [{ description: `Deposit (${pct}%) for ${order.ref}`, qty: 1, unitPrice: depositNet(order.total, pct) }];
    } else if (p.data.kind === "balance") {
      const left = balanceNet(order.total, prior);
      if (left <= 0) return bad("This order is already fully invoiced.");
      items = [{ description: `Balance for ${order.ref}`, qty: 1, unitPrice: left }];
    } else {
      if (!p.data.items?.length) return bad("Add at least one line.");
      items = p.data.items;
    }
    const due = p.data.dueDate || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    let inv;
    try {
      inv = await issueInvoice({
        staff: g.staff,
        order,
        request: null,
        kind: p.data.kind,
        items,
        dueDate: due,
        notes: p.data.notes,
        vatRate: s.vatRate,
      });
    } catch (e) {
      return bad(e.message);
    }
    const r = await loadRequest(order.requestId);
    if (r && order.customerEmail)
      await sendLetter({
        to: order.customerEmail,
        event: "invoice.issued",
        ...invoiceSent({
          division: order.division,
          name: r.contact?.name,
          ref: order.ref,
          number: inv.number,
          kind: p.data.kind,
          amount: inv.total,
          total: order.total,
          due: docDate(due),
          href: `${siteUrl()}/invoice/${inv.number}?k=${trackKeyFor(r)}`,
        }),
      });
    await pushToCustomer(order.customerEmail, {
      title: `Invoice ${inv.number}`,
      body: `Amount due: ${naira(inv.total)}. Tap to view and pay.`,
      href: `/account/jobs/${encodeURIComponent(order.ref)}`,
    });
    await audit(g.staff, "invoice.issue", { id: inv.id, ref: order.ref }, { total: inv.total, kind: p.data.kind });
    return json({ ok: true, ...inv });
  }

  const d = await db()
    .collection("invoices")
    .doc(String(b?.id || ""))
    .get();
  if (!d.exists) return bad("Invoice not found", 404);
  const inv = snap(d);

  if (b.action === "void") {
    const g = await staffGuard("invoices:void", inv.division);
    if (g.error) return g.error;
    if (inv.status === "void") return bad("Already void.");
    if ((inv.paid || 0) > 0 || (inv.credited || 0) > 0)
      return bad("An invoice with payments or credit notes cannot be voided. Issue a credit note instead.");
    try {
      await reverseJournal(`invoice-${inv.id}`, g.staff.name || g.staff.email, "Invoice voided");
    } catch (e) {
      return bad(e.message);
    }
    await d.ref.update({
      status: "void",
      voidedBy: g.staff.name || g.staff.email,
      voidedAt: FieldValue.serverTimestamp(),
    });
    await audit(g.staff, "invoice.void", { id: inv.id, ref: inv.number });
    return json({ ok: true });
  }
  if (b.action === "credit") {
    const g = await staffGuard("invoices:create", inv.division);
    if (g.error) return g.error;
    const net = L.toMinor(Number(b.net)),
      vat = Math.round((net * (inv.vatRate || 0)) / 100),
      total = net + vat;
    if (net <= 0 || String(b.reason || "").trim().length < 3) return bad("Enter an amount and a reason.");
    if (total > outstandingMinor(inv)) return bad("A credit note cannot be more than the invoice still owes.");
    const number = await nextNumber("CN"),
      cref = db().collection("creditNotes").doc();
    try {
      await postJournal({
        id: `credit-${cref.id}`,
        memo: `Credit note ${number} (${inv.number})`,
        source: { type: "credit", id: cref.id, ref: number },
        lines: L.creditNote({ division: inv.division, net, vat }),
        by: g.staff.name || g.staff.email,
      });
    } catch (e) {
      return bad(e.message);
    }
    await cref.set({
      number,
      invoiceId: inv.id,
      invoiceNumber: inv.number,
      net: L.fromMinor(net),
      vat: L.fromMinor(vat),
      total: L.fromMinor(total),
      reason: String(b.reason).slice(0, 300),
      createdBy: g.staff.name || g.staff.email,
      createdAt: FieldValue.serverTimestamp(),
    });
    const credited = addMoney(inv.credited, L.fromMinor(total));
    await d.ref.update({ credited, status: invoiceStatus({ ...inv, credited }) });
    await audit(g.staff, "invoice.credit", { id: inv.id, ref: number }, { total: L.fromMinor(total) });
    return json({ ok: true, number });
  }
  return bad("Unknown action");
}

/** Safe to send twice (offline replays, double taps): the same Idempotency-Key gets the first answer. */
export const POST = idempotent(handlePOST, "invoices");
