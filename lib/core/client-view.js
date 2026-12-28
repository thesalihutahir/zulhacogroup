// What the customer sees of their jobs, in plain words. Pure: from records already loaded and checked to be theirs.
import { jobRow, shortDay } from "./jobs-list.js";
import { outstandingMinor } from "./invoice.js";
import { ORDER_STATUS, REQUEST_STATUS } from "../constants.js";
import { naira } from "../format.js";

const DAY = { day: "numeric", month: "short", timeZone: "Africa/Lagos" };
/** "4 Dec" */
export const dayMonth = (ms) => (ms ? new Date(ms).toLocaleDateString("en-GB", DAY) : "");
export const openInvoice = (invoices) =>
  (invoices || []).find((i) => ["issued", "part_paid"].includes(i.status)) || null;
const quoteOpen = (q, now) => !!q && q.status === "sent" && (!q.validUntil || q.validUntil > now);

/** One job. r: request, o: its order or null, q: its newest quote or null, invoices: this job's invoices. */
export function clientJob(r, o, q, invoices = [], now = Date.now()) {
  const row = jobRow(r, o, now);
  const inv = openInvoice(invoices),
    out = inv ? outstandingMinor(inv) / 100 : 0;
  const done = row.step === "done";
  return {
    id: r.id,
    ref: r.ref,
    division: r.division,
    title: row.what || r.ref,
    icon: row.icon,
    step: row.step,
    status: row.step === "quote" && !quoteOpen(q, now) && !o ? "Quote" : row.stepLabel,
    tone: done ? "success" : row.step === "request" ? "info" : row.tone,
    open: !done && row.step !== "stopped",
    held: row.held,
    due: row.dueLabel,
    sub: done
      ? `${o?.closedHow === "client" ? "Received" : "Collected"} ${dayMonth(o?.closedAt || (o?.history || []).filter((h) => h.to === "completed").pop()?.at)}`
      : row.step === "stopped"
        ? `Sent ${dayMonth(r.createdMs)}`
        : row.dueLabel
          ? `Due ${row.dueLabel}`
          : `Sent ${dayMonth(r.createdMs)}`,
    quote: quoteOpen(q, now) && !o ? { id: q.id, total: q.total } : null,
    proof: o?.status === "proof_sent",
    owed: row.step === "stopped" ? 0 : row.owed || 0,
    paid: Number(o?.paid) || 0,
    invoice: inv ? { number: inv.number, kind: inv.kind, out } : null,
    createdMs: r.createdMs,
  };
}

const printed = (j) => (j.division === "prints" ? "Printing" : "The work");
/** The one thing at the top of the account: what the customer has to do, or where the newest job is. */
export function heroOf(jobs) {
  const live = jobs.filter((j) => j.open);
  const at = (j, path = "") => `/account/jobs/${encodeURIComponent(j.ref)}${path}`;
  const pick = (f) => live.find(f);
  let j;
  if ((j = pick((x) => x.proof)))
    return {
      job: j.title,
      title: "Your proof is ready to check",
      note: `${printed(j)} starts after you approve it`,
      button: "See my proof",
      href: at(j, "/proof"),
      waiting: true,
      division: j.division,
    };
  if ((j = pick((x) => x.quote)))
    return {
      job: j.title,
      title: `Your price is ${naira(j.quote.total)}`,
      note: "We start once you accept it and pay",
      button: "See my quote",
      href: at(j, "/quote"),
      waiting: true,
      division: j.division,
    };
  if ((j = pick((x) => x.step === "payment" && x.invoice)))
    return {
      job: j.title,
      title: `Pay ${naira(j.invoice.out)} to start`,
      note: "The work begins as soon as it is paid",
      button: "Pay now",
      href: `/invoice/${encodeURIComponent(j.invoice.number)}/pay`,
      waiting: true,
      division: j.division,
    };
  if ((j = pick((x) => x.step === "ready")))
    return {
      job: j.title,
      title: "Your job is ready",
      note: "Show your code at the front desk",
      button: "See my code",
      href: at(j),
      waiting: true,
      division: j.division,
    };
  if (!(j = live[0])) return null;
  const words = {
    request: ["We have your request", "We are working out your price"],
    quote: ["Your price has run out", "Ask us for a new one"],
    payment: ["We are preparing your bill", "You can pay it here"],
    design: ["We are on your design", "You will check it before we go on"],
    production: [
      j.division === "prints" ? "Your job is printing" : "Your job is being made",
      "We tell you when it is ready",
    ],
  }[j.step] || ["Your job is with us", ""];
  return {
    job: j.title,
    title: j.held ? "Your job is on hold" : words[0],
    note: j.held ? "Message us if you have a question" : words[1],
    button: "See my job",
    href: at(j),
    waiting: false,
    division: j.division,
  };
}

/** The "To pay" rows: every job with money left on it, and any other open invoice. */
export function toPay(jobs, invoices) {
  const rows = jobs
    .filter((j) => j.owed > 0 || (j.invoice && j.step !== "stopped"))
    .map((j) => ({
      key: j.id,
      title: `${naira(j.owed || j.invoice.out)} left`,
      job: j.title,
      sub:
        j.step === "payment"
          ? "Pay to start the work"
          : j.step === "done"
            ? "This job is finished. Please pay the rest"
            : "Pay now or when you collect",
      href: j.invoice
        ? `/invoice/${encodeURIComponent(j.invoice.number)}/pay`
        : `/account/jobs/${encodeURIComponent(j.ref)}`,
      amount: j.owed || j.invoice.out,
    }));
  const known = new Set(jobs.map((j) => j.ref));
  for (const i of invoices)
    if (i.out > 0 && !known.has(i.ref))
      rows.push({
        key: i.id,
        title: `${naira(i.out)} left`,
        job: i.number,
        sub: `Invoice ${i.number}`,
        href: `/invoice/${encodeURIComponent(i.number)}/pay`,
        amount: i.out,
      });
  return rows;
}

const SAID = {
  new: "We received your request",
  contacted: "We are working on your price",
  quoted: "Your price is ready",
  accepted: "You accepted the price",
  confirmed: "Your order is placed",
  proof_sent: "Your proof is ready to check",
  proof_approved: "You approved the proof",
  awaiting_specs: "We are preparing your design",
  in_production: "Your job is in production",
  quality_check: "We are checking your finished job",
  ready: "Your job is ready",
  delivered: "Your job was delivered",
  completed: "Your job is done",
  cancelled: "This job was stopped",
  lost: "This request was closed",
  closed: "This request was closed",
  on_hold: "Your job is on hold",
};
/** Everything that happened, newest first: [{ key, title, job, at, href }]. pairs: [[request, order or null]]. */
export function happenings(pairs, limit = 40) {
  return pairs
    .flatMap(([r, o]) =>
      [
        ...(r.history || []).filter((h) => h.to && h.to !== "converted"),
        ...(o?.history || []).filter((h) => h.to && h.visible !== false),
      ].map((h, i) => ({
        key: `${r.id}-${i}-${h.at}`,
        title: SAID[h.to] || ORDER_STATUS[h.to] || REQUEST_STATUS[h.to] || "Your job moved on",
        job: o?.summary || r.summary || r.serviceTitle || r.ref,
        icon:
          h.to === "proof_sent"
            ? "image"
            : h.to === "quoted"
              ? "quote"
              : ["ready", "completed"].includes(h.to)
                ? "check"
                : "clock",
        at: Number(h.at) || 0,
        href: `/account/jobs/${encodeURIComponent(r.ref)}`,
      }))
    )
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);
}
export { shortDay };
