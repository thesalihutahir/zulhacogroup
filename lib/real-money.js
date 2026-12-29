import "server-only";
import { db } from "./firebase-admin";
import { keysDiffer, lookupKey, modeOf, paymentsKey, ps } from "./paystack";
import { journalWrites } from "./ledger";

// Which records belong to real money, so that clearing the test data leaves them alone. Paystack is the judge: only
// what its live account knows is real. A job that a real payment belongs to is kept whole, with its customer, because
// half of a job would leave the books unbalanced.

const MOST = 20000;
async function all(name) {
  const s = await db().collection(name).limit(MOST).get();
  // Only part of the records could be judged, and the rest would be deleted unseen.
  if (s.size >= MOST) throw new Error(`There are too many records in "${name}" to check, so nothing was cleared.`);
  return s.docs.map((d) => ({ ...d.data(), id: d.id }));
}

/** Every row of one of Paystack's lists. Throws when it cannot be read in full: then nothing may be cleared. */
async function everything(path, key) {
  const out = [];
  for (let page = 1; page <= 200; page++) {
    const rows = (await ps(`${path}${path.includes("?") ? "&" : "?"}perPage=100&page=${page}`, { key })).data || [];
    out.push(...rows);
    if (rows.length < 100) return out;
  }
  throw new Error("Paystack's list is too long to check, so nothing was cleared.");
}

/** { keep(collection, id), count(collection), emails, records }: what must stay. Throws when Paystack cannot confirm what is real. */
export async function realMoney() {
  const kept = {},
    put = (c, id) => id && (kept[c] ||= new Set()).add(String(id)),
    has = (c, id) => !!kept[c]?.has(String(id)),
    emails = new Set();
  const accounts = await all("payAccounts");
  const result = () => ({
    keep: has,
    count: (c) => kept[c]?.size || 0,
    emails,
    records: Object.values(kept).reduce((n, s) => n + s.size, 0),
  });
  if (keysDiffer())
    throw new Error("One Paystack key is for tests and the other for real money. Make both live first.");
  // Either key can be the only one: sending money works without the payments key.
  const key = paymentsKey() || lookupKey();
  if (modeOf(key) !== "live") {
    if (accounts.some((a) => a.mode === "live"))
      throw new Error("Real customers' account numbers are on record, so put the live Paystack key back first.");
    return result();
  }
  let paid, sent, payouts;
  try {
    [paid, sent, payouts] = await Promise.all([
      // All of them: a refunded payment is no longer "success" ("reversed"), and it was still real money.
      everything("/transaction", key).then((ts) => ts.filter((t) => !["failed", "abandoned"].includes(t.status))),
      everything("/transfer", lookupKey()),
      everything("/settlement", key),
    ]);
  } catch (e) {
    console.error("real money", e.message);
    throw new Error(
      "Paystack could not confirm which payments are real, so nothing was cleared. Try again in a minute."
    );
  }
  // Someone who is on Paystack's page now may pay a minute after the list was read.
  const hour = Date.now() - 3600000;
  if ((await all("paymentAttempts")).some((a) => a.status === "pending" && a.createdMs > hour))
    throw new Error("Someone started an online payment in the last hour. Wait until it is paid or an hour has passed.");
  const refs = new Set([...paid, ...sent].map((t) => String(t.reference || "")).filter(Boolean)),
    payoutIds = new Set(payouts.map((p) => String(p.id)));
  const NAMES =
    "paymentAttempts payments donations orders invoices creditNotes refunds requests quotes files bankRefs disputes transfers payees payrollTransfers payrollRuns payslips paystackSettlements paystackPlans savedCards subscriptions moneyIssues journals activity counters";
  const at = Object.fromEntries(await Promise.all(NAMES.split(" ").map(async (c) => [c, await all(c)])));
  /** Keep the rows of a collection that fit, and return them. */
  const keepIf = (c, fits) => at[c].filter(fits).map((x) => (put(c, x.id), x));

  // Payments and gifts, then the whole job each payment belongs to.
  const tries = keepIf("paymentAttempts", (a) => refs.has(a.id)),
    targets = new Set(tries.map((a) => a.targetId).filter(Boolean));
  keepIf("donations", (d) => refs.has(d.reference) || targets.has(d.id)).forEach((d) => emails.add(d.email));
  const orderIds = new Set([
    ...at.payments.filter((p) => refs.has(p.reference)).map((p) => p.orderId),
    ...at.invoices.filter((i) => targets.has(i.id)).map((i) => i.orderId),
  ]);
  const orders = keepIf("orders", (o) => orderIds.has(o.id)),
    requestIds = new Set(orders.map((o) => o.requestId).filter(Boolean));
  const invoices = keepIf("invoices", (i) => orderIds.has(i.orderId));
  keepIf("payments", (p) => orderIds.has(p.orderId));
  keepIf("creditNotes", (n) => has("invoices", n.invoiceId));
  keepIf("refunds", (r) => orderIds.has(r.orderId) || refs.has(r.reference));
  keepIf("disputes", (d) => refs.has(d.reference));
  keepIf("bankRefs", (b) => has("payments", b.paymentId));
  const requests = keepIf("requests", (r) => requestIds.has(r.id));
  keepIf("quotes", (q) => requestIds.has(q.requestId));
  keepIf("files", (f) => requestIds.has(f.requestId));
  for (const x of [...orders, ...invoices, ...requests, ...tries])
    emails.add(x.customer?.email || x.customerEmail || x.email);

  // Money sent out, and what Paystack paid into the bank.
  const transfers = keepIf("transfers", (t) => refs.has(t.id));
  keepIf("payees", (p) => transfers.some((t) => t.payee === p.id));
  const runs = new Set(keepIf("payrollTransfers", (t) => refs.has(t.id)).map((t) => t.runId));
  keepIf("payrollRuns", (r) => runs.has(r.id));
  keepIf("payslips", (p) => runs.has(p.runId) || [...runs].some((r) => p.id.startsWith(`${r}_`)));
  keepIf("paystackSettlements", (s) => payoutIds.has(s.id));

  // What only exists in Paystack's live account.
  accounts.filter((a) => a.mode === "live").forEach((a) => (put("payAccounts", a.id), emails.add(a.email)));
  const plans = keepIf("paystackPlans", (p) => p.id.startsWith("live-")).map((p) => p.code);
  keepIf("subscriptions", (s) => plans.includes(s.plan)).forEach((s) => emails.add(s.email));
  keepIf("savedCards", (s) => (s.cards || []).some((c) => c.mode === "live"));

  const low = new Set([...emails].filter(Boolean).map((e) => String(e).toLowerCase()));
  emails.clear();
  for (const e of low) (emails.add(e), put("customers", e.replace(/\//g, "_")));

  // The books and the activity log of everything above, then the entries that undo a kept entry.
  const ids = new Set([...refs, ...Object.values(kept).flatMap((s) => [...s])]);
  keepIf("journals", (j) => ids.has(String(j.source?.id)));
  for (let n = -1; n !== kept.journals?.size;) {
    n = kept.journals?.size;
    keepIf("journals", (j) => j.source?.type === "reversal" && has("journals", j.source.id));
  }
  keepIf("activity", (a) => ids.has(String(a.ref?.id)));
  keepIf("moneyIssues", (m) => [...ids].some((id) => id.length > 8 && m.id.includes(id)));
  // Numbers go on from where they are: a new invoice must never get the number of one that was kept.
  if (kept.invoices || kept.transfers || kept.creditNotes || kept.payrollRuns) keepIf("counters", () => true);
  return result();
}

/** Running balances are only the sum of the journal, so after a clear they are added up again from what is left. */
export async function rebuildBalances() {
  for (const j of await all("journals"))
    for (const w of journalWrites({ id: j.id, date: j.date, source: j.source, lines: j.lines }))
      if (w.mode === "merge") await w.ref.set(w.data, { merge: true });
}
