import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { invoiceDoc, receiptDoc, creditDoc } from "@/lib/doc-parts";
import { verifyUrl, collectText } from "@/lib/verify";
import { loadRequest, trackKeyFor, siteUrl } from "@/lib/api";
import { statusTone } from "@/lib/status";
import { listOrders } from "@/lib/queries";
import { jobRow } from "@/lib/core/jobs-list.js";
import { naira } from "@/lib/format";

export const INVOICE_LABEL = { issued: "Unpaid", part_paid: "Part paid", paid: "Paid", void: "Void" };

/** Every invoice this person may see, newest first. null when Finance is off. */
export async function loadInvoices(staff) {
  if (!moduleOn(await getSettings(), "finance")) return null;
  const vis = visibleDivisions(staff, "invoices:view");
  const today = new Date().toISOString().slice(0, 10);
  const [is, ds] = await Promise.all([
    db().collection("invoices").orderBy("createdAt", "desc").limit(500).get(),
    db().collection("orders").where("debt", "==", true).get(),
  ]);
  // Jobs handed over (closed) while money was still owed: Finance follows these up as debts.
  const debtOrders = new Set(ds.docs.map((d) => d.id));
  const rows = is.docs
    .map(snap)
    .filter((i) => !vis || vis.includes(i.division))
    .map((i) => {
      const owed = outstandingMinor(i) / 100;
      return {
        id: i.id,
        number: i.number,
        ref: i.ref,
        orderId: i.orderId || "",
        customer: i.customer?.name || "",
        who: (
          String(i.customer?.phone || "")
            .replace(/\D/g, "")
            .slice(-10) || String(i.customer?.email || i.customer?.name || "")
        ).toLowerCase(),
        divisionLabel: i.divisionLabel,
        total: i.total,
        owed,
        totalText: naira(i.total),
        owedText: naira(owed),
        dueDate: i.dueDate || "",
        status: i.status,
        statusLabel: INVOICE_LABEL[i.status] || i.status,
        tone: statusTone("invoice", i.status),
        overdue: ["issued", "part_paid"].includes(i.status) && !!i.dueDate && i.dueDate < today,
        debt: owed > 0 && debtOrders.has(i.orderId),
      };
    });
  return { rows };
}

const WHERE = {
  payment: "Waiting for payment",
  design: "In design",
  production: "In production",
  ready: "Ready to collect",
  done: "Collected, still owes",
  stopped: "Stopped",
};
/** Owed to us: one row a customer, with the step their job is on. null when Finance is off. */
export async function loadOwed(staff) {
  const v = await loadInvoices(staff);
  if (!v) return null;
  const open = v.rows.filter((r) => r.owed > 0 && r.status !== "void"),
    orders = can(staff, "orders:view") && open.length ? await listOrders(staff) : [],
    byId = new Map(orders.map((o) => [o.id, o])),
    people = new Map();
  for (const r of open) {
    const key = r.who || r.id;
    if (!people.has(key)) people.set(key, []);
    people.get(key).push(r);
  }
  const rows = [...people.values()]
    .map((list) => {
      const [r] = list,
        o = byId.get(r.orderId),
        job = o && jobRow(null, o),
        many = new Set(list.map((x) => x.orderId || x.id)).size > 1;
      return {
        id: r.id,
        name: r.customer || "No name",
        owed: list.reduce((s, x) => s + x.owed, 0),
        sub: many ? `${list.length} bills` : (job && (WHERE[job.step] || job.stepLabel)) || r.number,
        late: list.some((x) => x.overdue),
        href: many
          ? `/admin/finance/invoices?view=all&q=${encodeURIComponent(r.customer)}`
          : job
            ? `/admin/jobs/${o.requestId}`
            : `/admin/finance/invoices/${r.id}`,
      };
    })
    .sort((a, b) => b.owed - a.owed);
  return { rows, total: rows.reduce((s, r) => s + r.owed, 0) };
}

/** One invoice with what the page shows: the invoice, its receipt (view "receipt") or a credit note
 *  (view "credit", cn), the switch buttons, payments and credit notes. */
export async function loadInvoice(staff, id, sp = {}) {
  const d = await db().collection("invoices").doc(id).get();
  if (!d.exists || !can(staff, "invoices:view", d.data().division)) return { notFound: true };
  const inv = snap(d),
    settings = await getSettings();
  const [ps, cs] = await Promise.all([
    db().collection("payments").where("invoiceId", "==", id).get(),
    db().collection("creditNotes").where("invoiceId", "==", id).get(),
  ]);
  const receipt = sp.view === "receipt" && inv.paid > 0;
  const cns = cs.docs.map(snap),
    cn = sp.view === "credit" ? cns.find((c) => c.id === sp.cn) : null;
  const payments = ps.docs.map(snap).sort((x, y) => (x.at || 0) - (y.at || 0));
  const out = outstandingMinor(inv) / 100;
  const r = inv.requestId ? await loadRequest(inv.requestId) : null;
  const payUrl = r ? `${siteUrl()}/invoice/${encodeURIComponent(inv.number)}/pay?k=${trackKeyFor(r)}` : null;
  const doc = cn
    ? creditDoc(cn, inv, settings, { url: verifyUrl("c", cn.number) })
    : receipt
      ? receiptDoc(inv, payments, settings, out, {
          url: verifyUrl("r", inv.number),
          collect: collectText(inv.ref),
        })
      : invoiceDoc(inv, settings, { outstanding: out, payUrl });
  const switches = [
    ...(receipt || cn ? [{ label: "Show the invoice", query: {} }] : []),
    ...(inv.paid > 0 && !receipt ? [{ label: "Show the receipt", query: { view: "receipt" } }] : []),
    ...cns
      .filter((c) => c.id !== cn?.id)
      .map((c) => ({ label: `Credit note ${c.number}`, query: { view: "credit", cn: c.id } })),
  ];
  return {
    id,
    number: inv.number,
    ref: inv.ref,
    orderId: inv.orderId,
    doc,
    paper: `/api/papers/invoice/${encodeURIComponent(inv.number)}${
      cn ? `?view=credit&cn=${cn.id}` : receipt ? "?view=receipt" : ""
    }`,
    slip: receipt ? `/api/papers/invoice/${encodeURIComponent(inv.number)}?view=slip` : null,
    switches,
    payments: payments.map((p) => ({
      id: p.id,
      label: `${p.method}${p.reference ? ` · ${p.reference}` : ""}`,
      amount: naira(p.amount),
    })),
    credits: cns.map((c) => ({ id: c.id, label: `${c.number} · ${c.reason}`, amount: naira(c.total) })),
  };
}
