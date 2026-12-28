import "server-only";
// The job moves by itself (decided 21 Dec 2026): who gets a new request, what happens after a payment, the proof,
// Ready (with the balance bill) and the handover. Staff only do the work that needs a person.
import { db, FieldValue, snap } from "./firebase-admin";
import { loadRequest, trackUrl, siteUrl, trackKeyFor } from "./api";
import { ORDER_STATUS } from "./constants";
import { sendEmail, wrap, button } from "./email";
import { esc, naira } from "./format";
import { notifyUser, notifyCapability } from "./notify";
import { pushToCustomer } from "./push";
import { hasAccount } from "./customers";
import { getSettings } from "./settings";
import { moduleOn } from "./modules";
import { issueInvoice } from "./finance";
import { can, normalizeStaff } from "./core/roles.js";
import { protectedUid, getRolesMap } from "./roles-store";
import { balanceNet } from "./core/invoice.js";
import { REQUEST_OPEN, ORDER_OPEN, leastBusy, owedOn } from "./core/job-flow.js";

const day = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * Who may be given a job in one division. kind "sales": sends quotes. kind "production": moves jobs on, and is not
 * the front desk.
 */
export async function teamFor(division, kind) {
  const [s, map] = await Promise.all([db().collection("staff").limit(300).get(), getRolesMap()]),
    pUid = protectedUid();
  const cap = kind === "sales" ? "quotes:create" : "orders:edit";
  const people = s.docs
    .filter((d) => d.id !== pUid && d.data().active !== false)
    .map((d) => normalizeStaff(d.id, d.data(), pUid))
    .filter((st) => can(st, cap, division, map));
  const holds = (st, scope) => (st.assignments || []).some((a) => map[a.roleId]?.scope === scope);
  // The Front Desk (or Production) people first. In a small team without them, whoever runs the jobs: someone who may
  // both quote and move jobs on, such as the COO.
  let team = people.filter(
    (st) => holds(st, "division") && (kind === "sales" || !can(st, "quotes:create", division, map))
  );
  if (!team.length)
    team = people.filter((st) => ["quotes:create", "orders:edit"].every((c) => can(st, c, division, map)));
  return team.map((st) => ({ uid: st.uid, name: st.name || st.email, email: st.email || null }));
}

/** Give a new request to the Sales person in its division with the fewest open requests. Returns the person or null. */
export async function assignSales(request, { prefer = null } = {}) {
  try {
    const team = await teamFor(request.division, "sales");
    let pick = prefer ? team.find((t) => t.uid === prefer) : null;
    if (!pick) {
      const rs = await db().collection("requests").where("division", "==", request.division).get();
      const open = {},
        last = {};
      for (const d of rs.docs) {
        const r = d.data();
        if (!r.assignedTo || d.id === request.id) continue;
        if (REQUEST_OPEN.includes(r.status)) open[r.assignedTo] = (open[r.assignedTo] || 0) + 1;
        last[r.assignedTo] = Math.max(last[r.assignedTo] || 0, r.createdMs || 0);
      }
      pick = leastBusy(team, open, last);
    }
    if (!pick) return null;
    await db()
      .collection("requests")
      .doc(request.id)
      .update({
        assignedTo: pick.uid,
        assignedName: pick.name,
        assignedEmail: pick.email,
        history: FieldValue.arrayUnion({
          at: Date.now(),
          by: "System",
          note: prefer === pick.uid ? `Assigned to ${pick.name}` : `Assigned to ${pick.name} automatically`,
        }),
      });
    if (prefer !== pick.uid)
      await notifyUser(pick.uid, {
        title: `New request ${request.ref} is yours`,
        body: request.contact?.name || "",
        href: `/admin/jobs/${request.id}`,
        type: "request",
      });
    return pick;
  } catch (e) {
    console.error("assignSales", e.message);
    return null;
  }
}

/** After payment, give the job to the production person with the fewest open jobs. */
export async function assignProduction(order) {
  if (order.productionAssigned) return null;
  try {
    const team = await teamFor(order.division, "production");
    const os = await db().collection("orders").where("division", "==", order.division).get();
    const open = {},
      last = {};
    for (const d of os.docs) {
      const o = d.data();
      if (!o.productionAssigned || !o.assignedTo || d.id === order.id) continue;
      if (ORDER_OPEN.includes(o.status)) open[o.assignedTo] = (open[o.assignedTo] || 0) + 1;
      last[o.assignedTo] = Math.max(last[o.assignedTo] || 0, o.productionAt || 0);
    }
    const pick = leastBusy(team, open, last);
    if (!pick) return null;
    await db()
      .collection("orders")
      .doc(order.id)
      .update({
        assignedTo: pick.uid,
        assignedName: pick.name,
        productionAssigned: true,
        productionAt: Date.now(),
        history: FieldValue.arrayUnion({ at: Date.now(), by: "System", note: `Production given to ${pick.name}` }),
      });
    await notifyUser(pick.uid, {
      title: `${order.ref} is paid and ready for you`,
      body: order.customer?.name || "",
      href: `/admin/jobs/${order.requestId}`,
      type: "request",
    });
    return pick;
  } catch (e) {
    console.error("assignProduction", e.message);
    return null;
  }
}

/**
 * Move an order to a status, write it in the history and (unless notify is false) tell the client: behind the bell in
 * their account and by phone notification. Only a proof is emailed, to someone without an account. `extra` adds fields
 * to the same update.
 */
export async function moveOrder(order, to, { by, note = "", notify = true, extra = {}, push = null } = {}) {
  await db()
    .collection("orders")
    .doc(order.id)
    .update({
      status: to,
      ...extra,
      history: FieldValue.arrayUnion({
        at: Date.now(),
        by,
        from: order.status,
        to,
        note: String(note || "").slice(0, 500),
        visible: true,
      }),
    });
  if (notify === false) return;
  const r = to === "proof_sent" && !(await hasAccount(order.customerEmail)) && (await loadRequest(order.requestId));
  if (r)
    await sendEmail({
      to: order.customerEmail,
      event: "order.status",
      subject: `Update on ${order.ref}: ${ORDER_STATUS[to]}`,
      html: wrap(ORDER_STATUS[to], `${note ? `<p>${esc(note)}</p>` : ""}${button(trackUrl(r), "See your job")}`),
    });
  await pushToCustomer(order.customerEmail, {
    title: `${order.ref}: ${ORDER_STATUS[to]}`,
    body: note || "",
    href: `/account/jobs/${encodeURIComponent(order.ref)}`,
    sound: "notify",
    ...(push || {}),
  });
}

/** After any payment on an order: the first money starts the work (Design) and hands it to production. */
export async function afterPayment(orderId, by = "System") {
  try {
    const od = await db().collection("orders").doc(orderId).get();
    if (!od.exists) return;
    const o = snap(od);
    if (o.status === "confirmed" && Number(o.paid) > 0) {
      await moveOrder(o, "awaiting_specs", {
        by,
        note: "Payment received. We have started on your design.",
        push: { title: `${o.ref}: payment received`, body: "We have started on your design.", sound: "payment" },
      });
      await assignProduction(o);
    }
    if (o.debt && owedOn(o) === 0)
      await od.ref.update({
        debt: false,
        debtClearedAt: Date.now(),
        history: FieldValue.arrayUnion({ at: Date.now(), by, note: "Debt paid in full" }),
      });
  } catch (e) {
    console.error("afterPayment", e.message);
  }
}

/** Staff sent a proof (the files are already attached and shared): the client is asked to approve it. */
export async function sendProof(order, { by, note = "" }) {
  if (!["confirmed", "awaiting_specs", "proof_sent", "proof_approved", "in_production"].includes(order.status))
    throw new Error("A proof can be sent while the job is in Design.");
  const fs = await db().collection("files").where("requestId", "==", order.requestId).get();
  if (!fs.docs.some((d) => d.data().kind === "proof" && d.data().visibility === "customer"))
    throw new Error("Upload the proof first.");
  await moveOrder(order, "proof_sent", {
    by,
    note: note || "Your proof is ready. Please approve it or tell us what to change.",
    push: { title: `${order.ref}: your proof is ready`, body: "Tap to approve it or ask for changes." },
  });
}

/**
 * Bills whatever is not billed yet on a job, once: at Ready, or earlier when the client wants to pay the rest now.
 * Returns { inv: the new balance invoice or null, prior: the invoices already there }.
 */
export async function billBalance(order, by = "System (job ready)") {
  const settings = await getSettings();
  if (!moduleOn(settings, "finance")) return { inv: null, prior: [] };
  const prior = (await db().collection("invoices").where("orderId", "==", order.id).get()).docs.map(snap),
    left = balanceNet(order.total, prior);
  if (!(left > 0)) return { inv: null, prior };
  const inv = await issueInvoice({
    staff: { name: by },
    order,
    request: null,
    kind: "balance",
    items: [{ description: `Balance for ${order.ref}`, qty: 1, unitPrice: left }],
    dueDate: day(Date.now()),
    notes: "Balance due on collection or delivery.",
    vatRate: settings.vatRate,
  });
  return { inv, prior };
}

/**
 * The client asked to pay the rest before the job is Ready. Returns the open invoice to pay (made now if there is none).
 * Two taps at once make one bill: the order is marked first, and the second tap is told to wait a moment.
 */
export async function balanceToPay(order) {
  const open = async () =>
    (await db().collection("invoices").where("orderId", "==", order.id).get()).docs
      .map(snap)
      .find((i) => ["issued", "part_paid"].includes(i.status));
  const now = Date.now(),
    ref = db().collection("orders").doc(order.id);
  const had = await open();
  if (had) return had;
  const mine = await db().runTransaction(async (tx) => {
    const o = (await tx.get(ref)).data();
    if (["completed", "cancelled"].includes(o.status) || now - (o.balanceAskedMs || 0) < 60000) return false;
    tx.update(ref, { balanceAskedMs: now });
    return true;
  });
  if (!mine) return open();
  return (await billBalance(order, "Website (client is paying the balance)")).inv;
}

/**
 * Staff pressed Ready: the balance (if any) is billed at once, and the client gets one message with the collection
 * code and the pay link. Returns the balance invoice or null.
 */
export async function markReady(order, staff) {
  if (["ready", "delivered", "completed", "cancelled"].includes(order.status))
    throw new Error("This job is already past Ready.");
  const by = staff.name || staff.email;
  const { inv, prior } = await billBalance(order);
  await moveOrder(order, "ready", { by, notify: false });
  const r = await loadRequest(order.requestId);
  const owe = inv ? inv.total : owedOn(order);
  // A front desk job was billed whole at the start: its open bill is the one to pay.
  const bill = inv || (owe > 0 ? prior.find((i) => ["issued", "part_paid"].includes(i.status)) : null);
  const payLink = bill && r ? `${siteUrl()}/invoice/${encodeURIComponent(bill.number)}/pay?k=${trackKeyFor(r)}` : null;
  if (r)
    await sendEmail({
      to: order.customerEmail,
      event: "order.ready",
      subject: `${order.ref} is ready`,
      html: wrap(
        "Your job is ready",
        `<p>Open your account to see your collection code. Show it when you collect, or confirm in your account once it is delivered to you.</p>${
          owe > 0
            ? `<p>Balance to pay: <strong>${naira(owe)}</strong>.</p>${payLink ? button(payLink, "Pay the balance") : ""}`
            : ""
        }${button(trackUrl(r), "See your collection code")}`
      ),
    });
  await pushToCustomer(order.customerEmail, {
    title: `${order.ref} is ready`,
    body:
      owe > 0
        ? `Balance to pay: ${naira(owe)}. Tap to pay and see your collection code.`
        : "Tap to see your collection code.",
    href: `/account/jobs/${encodeURIComponent(order.ref)}`,
    sound: "success",
  });
  return inv;
}

/**
 * The job is handed over: closed at once. how: "scan" | "code" (staff typed it) | "phone" (no code: the phone
 * number matched, `note` says why) | "client" (the client confirmed) | "staff". Anything still owed stays on the open invoices and the order is marked as a debt for Finance.
 */
export async function closeJob(order, { by, how, note: why = "" }) {
  if (!["ready", "delivered"].includes(order.status)) throw new Error("Only a job that is Ready can be closed.");
  const owed = owedOn(order);
  const note =
    how === "client"
      ? "The client confirmed they received it."
      : how === "scan"
        ? "Handed over. Collection code scanned."
        : how === "code"
          ? "Handed over. Collection code checked."
          : how === "phone"
            ? `Handed over without a code (${why}). Phone number checked.`
            : "Handed over.";
  await moveOrder(order, "completed", {
    by,
    note: owed > 0 ? `${note} ${naira(owed)} still owed.` : note,
    notify: how !== "client",
    extra: {
      closedAt: Date.now(),
      closedHow: how,
      closedBy: by,
      ...(why ? { closedNote: why } : {}),
      ...(owed > 0 ? { debt: true, debtAmount: owed, debtSince: Date.now() } : {}),
    },
    push: { title: `${order.ref} is done`, body: "Thank you for working with us.", sound: "success" },
  });
  if (owed > 0)
    await notifyCapability("payments:record", order.division, {
      title: `Owed after handover: ${order.ref}`,
      body: `${order.customer?.name || order.customerEmail} still owes ${naira(owed)}.`,
      href: "/admin/finance/invoices",
      type: "money",
    });
  if (how === "client" && order.assignedTo)
    await notifyUser(order.assignedTo, {
      title: `${order.ref}: client confirmed delivery`,
      body: owed > 0 ? `${naira(owed)} still owed.` : "Job closed.",
      href: `/admin/jobs/${order.requestId}`,
      type: "request",
    });
  return { owed };
}
