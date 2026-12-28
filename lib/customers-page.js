import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { fmtDate, fmtWhen } from "@/lib/format";
import { can } from "@/lib/rbac";
import { feedbackWaiting } from "@/lib/marketing-page";
import { listOrders, listRequests } from "@/lib/queries";
import { jobRows } from "@/lib/core/jobs-list.js";
import { METHOD_LABEL } from "@/lib/core/counter.js";
import { customerFigures, jobsOf, mergeCustomers } from "@/lib/core/customers.js";

const card = (c) => ({
  id: c.id,
  name: c.name || "–",
  organisation: c.organisation || "",
  email: c.email || "–",
  phone: c.phone || "",
  city: c.city || "",
  lastRequest: c.lastRequestAt ? fmtDate(c.lastRequestAt) : "–",
});

/** Customers, most recent request first (Android app: /api/app/customers). */
export async function loadCustomers() {
  const s = await db().collection("customers").limit(500).get();
  return s.docs
    .map(snap)
    .sort((a, b) => (b.lastRequestAt || 0) - (a.lastRequestAt || 0))
    .map(card);
}

/** The Customers screen: every customer with how many jobs they have and what they still owe. */
export async function loadCustomerList(staff) {
  const seesMoney = can(staff, "orders:view");
  const [docs, requests, orders, waiting] = await Promise.all([
    db()
      .collection("customers")
      .limit(1000)
      .get()
      .then((s) => s.docs.map(snap)),
    can(staff, "requests:view") ? listRequests(staff) : [],
    seesMoney ? listOrders(staff) : [],
    feedbackWaiting(staff),
  ]);
  return {
    seesMoney,
    feedbackWaiting: waiting,
    canAdd: can(staff, "requests:create"),
    rows: mergeCustomers(docs)
      .map((c) => ({ ...card(c), ...customerFigures(c.keys, requests, orders) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** One customer: what they owe, their jobs, payments and files. null when there is no such customer. */
export async function loadCustomer(staff, id) {
  const c = snap(await db().collection("customers").doc(id).get());
  if (!c) return null;
  const [requests, orders, phoneTwin] = await Promise.all([
    can(staff, "requests:view") ? listRequests(staff) : [],
    can(staff, "orders:view") ? listOrders(staff) : [],
    // Their earlier card, from before they gave an email address.
    c.email && c.phone ? db().collection("customers").where("phone", "==", c.phone).limit(5).get() : null,
  ]);
  const docs = [c, ...(phoneTwin?.docs.map(snap) || []).filter((d) => !d.email && d.id !== c.id)];
  const { keys } = mergeCustomers(docs).find((d) => d.id === c.id);
  const os = jobsOf(keys, orders),
    jobs = jobRows(jobsOf(keys, requests), os);
  const [pays, files] = await Promise.all([
    os.length && can(staff, "orders:view")
      ? Promise.all(
          os.slice(0, 40).map((o) => db().collection("payments").where("orderId", "==", o.id).limit(20).get())
        ).then((x) => x.flatMap((s) => s.docs.map(snap)))
      : [],
    Promise.all(
      jobs
        .filter((j) => j.id)
        .slice(0, 40)
        .map((j) => db().collection("files").where("requestId", "==", j.id).limit(30).get())
    ).then((x) => x.flatMap((s) => s.docs.map(snap))),
  ]);
  const what = Object.fromEntries(jobs.map((j) => [j.orderId, j.what]));
  return {
    customer: card(c),
    owes: jobs.reduce((s, j) => s + (j.step === "stopped" ? 0 : j.owed || 0), 0),
    seesMoney: can(staff, "orders:view"),
    // A statement of account to send them.
    paper: can(staff, "invoices:view") ? `/api/papers/customer/${encodeURIComponent(c.id)}` : null,
    canAdd: can(staff, "requests:create"),
    canPay: can(staff, "payments:take") || can(staff, "payments:record"),
    jobs,
    payments: pays
      .sort((a, b) => b.at - a.at)
      .map((p) => ({
        id: p.id,
        amount: p.amount,
        title: what[p.orderId] || "Payment",
        sub: [METHOD_LABEL[p.method]?.[0] || p.method, fmtWhen(p.at)].filter(Boolean).join(", "),
      })),
    files: files
      .sort((a, b) => (b.createdMs || 0) - (a.createdMs || 0))
      .map((f) => ({ id: f.id, name: f.name, clean: f.status === "clean", status: f.status, kind: f.kind })),
  };
}
