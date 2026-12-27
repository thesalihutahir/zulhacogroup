// Which jobs belong to which customer. Pure.
import { owedOn, jobStep } from "./job-flow.js";

/** A Nigerian number written any way (0803…, +234 803…, 803…) → its last ten digits. "" when it is too short. */
export const phoneKey = (v) => {
  const d = String(v || "").replace(/\D/g, "");
  return d.length >= 7 ? d.slice(-10) : "";
};
const emailKey = (v) =>
  String(v || "")
    .trim()
    .toLowerCase();

/** The document id a customer is stored under: their email, or their phone when they gave no email. */
export const customerDocId = ({ email, phone }) =>
  emailKey(email) ? emailKey(email).replace(/\//g, "_") : `phone:${String(phone || "").replace(/\D/g, "")}`;

/** A job is matched by email when it has one, otherwise by phone. */
const keyOf = (x) => {
  const e = emailKey(x.customerEmail || x.email),
    c = x.customer || x.contact || x;
  return e ? `e:${e}` : phoneKey(c.phone) ? `p:${phoneKey(c.phone)}` : "";
};

/**
 * One entry per person. Somebody who first came in with only a phone number and later gave an email has two
 * documents; they are shown once, under the email, with the jobs of both.
 */
export function mergeCustomers(docs) {
  const withEmail = new Map(docs.filter((d) => d.email && phoneKey(d.phone)).map((d) => [phoneKey(d.phone), d.id]));
  const out = new Map(docs.map((d) => [d.id, { ...d, keys: [keyOf(d)].filter(Boolean) }]));
  for (const d of docs) {
    const owner = !d.email && withEmail.get(phoneKey(d.phone));
    if (!owner) continue;
    out.get(owner).keys.push(...out.get(d.id).keys);
    out.delete(d.id);
  }
  return [...out.values()];
}

/** How many jobs a customer has and what they owe on all of them. */
export function customerFigures(keys, requests, orders) {
  const mine = (x) => keys.includes(keyOf(x));
  const os = orders.filter(mine),
    ordered = new Set(os.map((o) => o.requestId)),
    rs = requests.filter((r) => mine(r) && r.status !== "converted" && !ordered.has(r.id));
  return {
    jobs: os.length + rs.length,
    ordered: os.length,
    owes: Math.round(os.filter((o) => !jobStep(null, o).stopped).reduce((s, o) => s + owedOn(o), 0) * 100) / 100,
  };
}
export const jobsOf = (keys, list) => list.filter((x) => keys.includes(keyOf(x)));
