import "server-only";
import { cache } from "react";
import { db, snap } from "@/lib/firebase-admin";
import { statusTone } from "@/lib/status";
import { customerId } from "@/lib/customers";
import { getSession } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { photoOf } from "@/lib/core/avatar.js";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { clientJob, dayMonth, heroOf, toPay } from "@/lib/core/client-view.js";
import { openDivisions } from "@/lib/core/quote-divisions.js";

const INV = { issued: "Unpaid", part_paid: "Part paid", paid: "Paid", void: "Void" };
const SHOWN = ["sent", "accepted", "rejected", "expired"];

/** The signed-in customer for the menu: { email, name, photo }, or null (a visitor, or staff). */
export const accountHolder = cache(async () => {
  const s = await getSession();
  if (!s || s.staff === true || !s.email) return null;
  const email = s.email.toLowerCase(),
    d = await db().collection("customers").doc(customerId(email)).get(),
    c = d.exists ? d.data() : {};
  return { email, name: c.name || email, first: (c.name || "").split(" ")[0], phone: c.phone || "", photo: photoOf(c) };
});

/** Whose colours a general account page wears: the only division taking requests, or the newest job's. */
export function accountWorld(settings, division) {
  const on = openDivisions(settings);
  return on.length === 1 ? on[0] : division || on[0] || "prints";
}

/**
 * Everything tied to a customer's verified email, shaped for the account screens.
 * A "job" is one request with its newest quote, its order and its invoices.
 */
export async function loadAccount(me) {
  const by = (c) => db().collection(c).where("customerEmail", "==", me.email).get();
  const [rs, os, qs, is, settings] = await Promise.all([
    by("requests"),
    by("orders"),
    by("quotes"),
    by("invoices"),
    getSettings(),
  ]);
  const orderOf = Object.fromEntries(os.docs.map(snap).map((o) => [o.requestId, o]));
  const quoteOf = {};
  for (const q of qs.docs.map(snap).filter((x) => SHOWN.includes(x.status))) {
    const cur = quoteOf[q.requestId];
    if (!cur || (q.version || 0) > (cur.version || 0)) quoteOf[q.requestId] = q;
  }
  const bills = is.docs.map(snap).filter((i) => i.status !== "void");
  const billsOf = {};
  for (const i of bills) (billsOf[i.requestId] ||= []).push(i);
  const requests = rs.docs.map(snap).sort((a, b) => b.createdMs - a.createdMs);
  const jobs = requests.map((r) => clientJob(r, orderOf[r.id] || null, quoteOf[r.id], billsOf[r.id]));
  const invoices = bills
    .sort((a, b) => (b.createdMs || 0) - (a.createdMs || 0))
    .map((i) => ({
      id: i.id,
      number: i.number,
      ref: i.ref,
      division: i.division,
      kind: i.kind,
      total: i.total,
      paid: Number(i.paid) || 0,
      out: outstandingMinor(i) / 100,
      status: INV[i.status] || i.status,
      tone: statusTone("invoice", i.status),
      date: dayMonth(i.createdMs),
    }));
  return {
    jobs,
    invoices,
    hero: heroOf(jobs),
    pay: toPay(jobs, invoices),
    world: accountWorld(settings, jobs[0]?.division),
    history: requests.map((r) => [r, orderOf[r.id] || null]),
  };
}
