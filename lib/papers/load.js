import "server-only";
// Finds the records behind a paper, checks who is asking, and returns the paper (lib/papers/make.js). Every paper has
// one address, /api/papers/<kind>/<which one>, that gives the same file to the website and the Android app.
import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequest, loadRequestByRef, siteUrl, trackKeyFor, customerEmail } from "@/lib/api";
import { getStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { getDivision } from "@/lib/content";
import site from "@/lib/site.json";
import { naira } from "@/lib/format";
import { creditDoc, dayOf, docDate, invoiceDoc, quoteDoc, receiptDoc, receiptNo } from "@/lib/doc-parts";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { fromMinor, toMinor } from "@/lib/core/ledger.js";
import { jobStep, owedOn } from "@/lib/core/job-flow.js";
import { METHOD_LABEL } from "@/lib/core/counter.js";
import { jobsOf, mergeCustomers } from "@/lib/core/customers.js";
import { slipStatus } from "@/lib/core/transfers.js";
import { roleLabel } from "@/lib/core/roles.js";
import { REGISTERS } from "@/lib/core/registers.js";
import { moneyText } from "@/lib/core/finance-view.js";
import { collectText, verifyUrl } from "@/lib/verify";
import { loadJobLabel, loadPayslip } from "@/lib/doc-pages";
import {
  booksPaper,
  labelPaper,
  letterPaper,
  listPaper,
  payslipPaper,
  reportPaper,
  slipPaper,
  statementPaper,
  totalRow,
} from "./make.js";

const co = site.company;
const NO = { status: 404, error: "We could not find that paper." };
const DENIED = { status: 403, error: "You do not have access to this paper." };
const one = async (col, field, value) => {
  const s = await db().collection(col).where(field, "==", value).limit(1).get();
  return s.empty ? null : snap(s.docs[0]);
};
const byId = async (col, id) => {
  const d = await db().collection(col).doc(String(id)).get();
  return d.exists ? snap(d) : null;
};
const byTime = (a, b) => (a.at || 0) - (b.at || 0);
const lagosDay = (ms) => new Date(ms + 3600000).toISOString().slice(0, 10);
const today = () => docDate(lagosDay(Date.now()));
/** "4 Jan 2027, 14:20" in Lagos time. */
const dayTime = (ms) => (ms ? `${dayOf(ms)}, ${new Date(ms + 3600000).toISOString().slice(11, 16)}` : "–");

/** The customer the request belongs to (their account or the link we sent them), or staff with the permission. */
const mayOpen = async (r, key, cap, division) => {
  if (r && (await customerAuth(null, r, key))) return true;
  const staff = await getStaff();
  return !!staff && !staff.mustEnroll && can(staff, cap, division);
};
/** The signed-in member of staff, once their second step is set up. */
const worker = async () => {
  const staff = await getStaff();
  return staff && !staff.mustEnroll ? staff : null;
};

async function quote(ref, q) {
  const r = await loadRequestByRef(ref.toUpperCase());
  if (!r) return NO;
  if (!(await mayOpen(r, q.k, "requests:view", r.division))) return DENIED;
  const found = (await db().collection("quotes").where("requestId", "==", r.id).get()).docs
    .map(snap)
    .filter((x) => ["sent", "accepted"].includes(x.status))
    .sort((a, b) => b.version - a.version)[0];
  if (!found) return NO;
  return letterPaper(quoteDoc(found, r, `${siteUrl()}/account/jobs/${encodeURIComponent(r.ref)}`), co);
}

/** An invoice, its receipt (view=receipt), a credit note (view=credit&cn=) or the counter slip (view=slip&pay=). */
async function invoice(number, q) {
  const inv = await one("invoices", "number", number);
  if (!inv) return NO;
  const r = inv.requestId ? await loadRequest(inv.requestId) : null;
  if (!(await mayOpen(r, q.k, "invoices:view", inv.division))) return DENIED;
  const settings = await getSettings(),
    out = fromMinor(outstandingMinor(inv));
  if (q.view === "credit") {
    const cn = await byId("creditNotes", q.cn || "-");
    if (!cn || cn.invoiceId !== inv.id) return NO;
    return letterPaper(creditDoc(cn, inv, settings, { url: verifyUrl("c", cn.number) }), co);
  }
  if (["receipt", "slip"].includes(q.view)) {
    if (!(inv.paid > 0)) return NO;
    const pays = (await db().collection("payments").where("invoiceId", "==", inv.id).get()).docs.map(snap).sort(byTime);
    const url = verifyUrl("r", inv.number);
    if (q.view === "receipt")
      return letterPaper(receiptDoc(inv, pays, settings, out, { url, collect: collectText(inv.ref) }), co);
    const at = q.pay ? pays.findIndex((p) => p.id === q.pay) : pays.length - 1,
      p = pays[at];
    if (!p) return NO;
    const later = pays.slice(at + 1).reduce((s, x) => s + toMinor(x.amount), 0),
      upTo = pays.slice(0, at).reduce((s, x) => s + toMinor(x.amount), 0),
      order = inv.orderId ? await byId("orders", inv.orderId) : null;
    return slipPaper(
      {
        division: inv.division,
        number: receiptNo(inv.number),
        when: dayTime(p.at),
        name: inv.customer?.name || "–",
        items: inv.items || [],
        vat: inv.vat,
        total: inv.total,
        before: fromMinor(upTo),
        method: METHOD_LABEL[p.method]?.[0] || (p.method === "paystack" ? "online" : p.method),
        amount: p.amount,
        left: fromMinor(toMinor(order ? owedOn(order) : out) + later),
        partial: !!order && toMinor(order.total) !== toMinor(inv.total),
        url,
        code: order && jobStep(r, order).step !== "done" ? collectText(inv.ref) : null,
      },
      co
    );
  }
  const payUrl = r ? `${siteUrl()}/invoice/${encodeURIComponent(inv.number)}/pay?k=${trackKeyFor(r)}` : null;
  return letterPaper(invoiceDoc(inv, settings, { outstanding: out, payUrl }), co);
}

/** A delivery note for a job: what is in it, no prices, and lines to sign. */
async function delivery(orderId, staff) {
  const o = await byId("orders", orderId);
  if (!o) return NO;
  if (!can(staff, "orders:view", o.division)) return DENIED;
  const q = o.quoteId ? await byId("quotes", o.quoteId) : null,
    items = q?.items || [],
    done = [...(o.history || [])].reverse().find((h) => ["delivered", "completed"].includes(h.to))?.at,
    number = o.ref.replace(/^ZG-/, "DN-"),
    collects = ["collection", "pickup"].includes(o.delivery?.method);
  const rows = items.length ? items.map((i) => [i.description, String(i.qty)]) : [[o.summary || o.ref, "1"]];
  return letterPaper(
    {
      division: o.division,
      title: "Delivery note",
      number,
      lead: [`${rows.length} ${rows.length === 1 ? "item" : "items"} ${collects ? "to collect" : "to deliver"}`, ""],
      panel: [
        ["Date", dayOf(done) || today()],
        ["Job", o.ref],
      ],
      to: {
        label: collects ? "Collected by" : "Deliver to",
        lines: [
          ...new Set([o.customer?.organisation || o.customer?.name, o.customer?.name]),
          !collects && o.delivery?.address,
          o.customer?.phone,
        ].filter(Boolean),
      },
      boxes: [
        ["Delivery number", number],
        ["How", collects ? "Collected at our office" : "Delivered by us"],
      ],
      qr: {
        url: `${siteUrl()}/account/jobs/${encodeURIComponent(o.ref)}`,
        caption: "Scan to confirm you received this",
      },
      columns: ["Item", "Qty"],
      rows,
      sign: ["Handed over by", "Received in good order by"],
      thanks: "Please check the goods before you sign",
      terms: "Prices are left off this note.",
    },
    co
  );
}

/** Proof of money we sent, for the person or supplier we paid. */
async function transfer(id, staff) {
  const [{ getTransfer }, { seesTransfer }] = await Promise.all([
    import("@/lib/transfers"),
    import("@/lib/transfers-page"),
  ]);
  const t = await getTransfer(id);
  if (!t) return NO;
  if (!seesTransfer(staff, t)) return DENIED;
  if (!t.sentMs) return { status: 409, error: "This money has not been sent yet, so there is no payment slip." };
  const amount = naira(t.amountKobo / 100),
    back = ["failed", "reversed"].includes(t.status),
    received = t.status === "received";
  return letterPaper(
    {
      division: "group",
      title: "Payment slip",
      number: t.number,
      lead: [back ? slipStatus(t.status) : received ? "Sent" : "On its way", amount],
      panel: [
        ["Date", dayTime(t.receivedMs || t.sentMs)],
        ["Status", slipStatus(t.status)],
      ],
      to: {
        label: "Paid to",
        lines: [t.to.accountName, t.to.bankName, `Account ending ${String(t.to.accountNumber || "").slice(-4)}`],
      },
      boxes: [
        ["Transfer number", t.number],
        ["Sent from", co.legal],
      ],
      qr: { url: verifyUrl("t", t.id), caption: "Scan to check this slip is genuine" },
      columns: ["What it was for", "Amount"],
      rows: [[t.purpose, amount]],
      totals: [[back ? "Not paid" : "Sent", amount, true]],
      stamp: back ? "VOID" : null,
      thanks: back ? null : "Proof of payment",
      terms: back ? "This money did not reach the account above." : "For the person or supplier we paid.",
    },
    co
  );
}

async function donation(id, q) {
  const d = await byId("donations", id);
  if (!d || d.status !== "success") return NO;
  const staff = q.k && d.key === q.k ? true : await worker();
  if (!staff || (staff !== true && !can(staff, "donations:view"))) return DENIED;
  const number = d.id.toUpperCase();
  return letterPaper(
    {
      division: "aid",
      title: "Receipt",
      number,
      lead: ["Donation received", naira(d.amount)],
      panel: [
        ["Date", dayOf(d.createdAt) || "–"],
        ["Paid by", "Online"],
      ],
      to: { label: "Received from", lines: d.anonymous ? ["Anonymous"] : [d.name || "Donor", d.email].filter(Boolean) },
      boxes: [
        ["Receipt number", number],
        ["For", d.fund || "General"],
      ],
      qr: { url: verifyUrl("g", d.id), caption: "Scan to check this receipt is genuine" },
      columns: ["Donation", "Amount"],
      rows: [[d.fund || "General", naira(d.amount)]],
      totals: [["Received", naira(d.amount), true]],
      stamp: "RECEIVED",
      thanks: "Thank you for your donation",
      terms: "Donations are kept apart from the company’s own money.",
    },
    co
  );
}

/** Everything a customer was billed and paid between two months, with a running balance. */
async function accountOf({ orders, invoices, name, lines, from, to }) {
  const live = invoices.filter((i) => i.status !== "void"),
    get = async (col) =>
      (await Promise.all(live.map((i) => db().collection(col).where("invoiceId", "==", i.id).get()))).flatMap((s) =>
        s.docs.map(snap)
      );
  const [pays, credits] = await Promise.all([get("payments"), get("creditNotes")]);
  const ms = (v) => (v?.toMillis ? v.toMillis() : Number(v) || 0),
    number = Object.fromEntries(live.map((i) => [i.id, i.number]));
  const moves = [
    ...live.map((i) => ({
      at: ms(i.createdMs || i.createdAt),
      what: "Invoice",
      ref: i.number,
      more: toMinor(i.total),
    })),
    ...pays.map((p) => ({
      at: ms(p.at),
      what: `Payment, ${(METHOD_LABEL[p.method]?.[0] || "online").toLowerCase().replace("pos", "POS")}`,
      ref: receiptNo(number[p.invoiceId]),
      less: toMinor(p.amount),
    })),
    ...credits.map((c) => ({ at: ms(c.createdAt), what: "Credit note", ref: c.number, less: toMinor(c.total) })),
  ].sort((a, b) => a.at - b.at || (b.more || 0) - (a.more || 0));
  const month = (m) => lagosDay(m.at).slice(0, 7),
    net = (l) => l.reduce((s, m) => s + (m.more || 0) - (m.less || 0), 0);
  let run = net(moves.filter((m) => month(m) < from));
  const inside = moves.filter((m) => month(m) >= from && month(m) <= to),
    opening = run,
    show = (v) => (v ? naira(fromMinor(v)) : "");
  const rows = [
    [docDate(`${from}-01`), "Balance brought forward", "", "", "", moneyText(opening)],
    ...inside.map((m) => {
      run += (m.more || 0) - (m.less || 0);
      return [dayOf(m.at), m.what, m.ref, show(m.more), show(m.less), moneyText(run)];
    }),
  ];
  const divs = [...new Set([...orders, ...live].map((x) => x.division))],
    division = divs.length === 1 ? divs[0] : "group",
    sum = (k) => naira(fromMinor(inside.reduce((s, m) => s + (m[k] || 0), 0))),
    [y, mo] = to.split("-").map(Number),
    now = lagosDay(Date.now()),
    last = `${to}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`,
    end = docDate(last > now ? now : last);
  const settings = await getSettings(),
    { paymentLines } = await import("@/lib/doc-parts"),
    banks = run > 0 ? paymentLines(settings, division).filter(([k]) => k) : [];
  return letterPaper(
    {
      division,
      title: "Statement",
      type: "statement",
      number: name,
      ref: `Statement, ${end}`,
      lead: run > 0 ? ["Balance to pay", moneyText(run)] : ["Nothing to pay", ""],
      panel: [
        ["From", docDate(`${from}-01`)],
        ["To", end],
      ],
      to: { label: "Account of", lines },
      boxes: [
        ["Invoiced", sum("more")],
        ["Paid and credited", sum("less")],
      ],
      side: banks.length ? { label: "Pay into", lines: banks } : null,
      qr: { url: `${siteUrl()}/account/payments`, caption: "Scan to see and pay what is left" },
      columns: ["Date", "Details", "Reference", "Invoiced", "Paid", "Balance"],
      left: [0, 1, 2],
      rows,
      totals: [["Balance to pay", moneyText(Math.max(0, run)), true]],
      stamp: null,
      thanks: "Thank you for your business",
      terms: "Tell us within 7 days if anything here looks wrong.",
    },
    co
  );
}
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const period = (q) => {
  const now = lagosDay(Date.now()).slice(0, 7),
    to = MONTH.test(q.to || "") ? q.to : now,
    from = MONTH.test(q.from || "") ? q.from : `${to.slice(0, 4)}-01`;
  return from <= to ? { from, to } : { from: to, to: from };
};
/** "me": the signed-in customer's own account. Otherwise a customer's id, for staff. */
async function customer(id, q) {
  if (id === "me") {
    const email = await customerEmail();
    if (!email) return DENIED;
    const by = async (col) => (await db().collection(col).where("customerEmail", "==", email).get()).docs.map(snap);
    const [orders, invoices, c] = await Promise.all([
      by("orders"),
      by("invoices"),
      byId("customers", email.replace(/\//g, "_")),
    ]);
    if (!invoices.length) return NO;
    const lines = [c?.organisation, c?.name, c?.phone, email].filter(Boolean);
    return accountOf({ orders, invoices, name: c?.name || "My account", lines, ...period(q) });
  }
  const staff = await worker();
  if (!staff || !can(staff, "customers:view") || !can(staff, "invoices:view")) return DENIED;
  const c = await byId("customers", id);
  if (!c) return NO;
  const twins = c.phone
    ? (await db().collection("customers").where("phone", "==", c.phone).limit(5).get()).docs.map(snap)
    : [];
  const docs = [c, ...twins.filter((d) => !d.email && d.id !== c.id)],
    { keys } = mergeCustomers(docs).find((d) => d.id === c.id),
    vis = visibleDivisions(staff, "invoices:view");
  // Their whole history, however old. Work from people who gave no email is told apart by phone number.
  const emails = keys.filter((k) => k.startsWith("e:")).map((k) => k.slice(2));
  if (keys.some((k) => k.startsWith("p:"))) emails.push(null);
  const all = async (col) =>
    jobsOf(
      keys,
      (await Promise.all(emails.map((e) => db().collection(col).where("customerEmail", "==", e).get()))).flatMap((s) =>
        s.docs.map(snap)
      )
    ).filter((x) => !vis || vis.includes(x.division));
  const [orders, invoices] = await Promise.all([all("orders"), all("invoices")]);
  if (!invoices.length) return { status: 404, error: "This customer has no invoices yet." };
  const lines = [c.organisation, c.name, c.phone, c.email].filter(Boolean);
  return accountOf({ orders, invoices, name: c.name, lines, ...period(q) });
}

async function payslip(id, staff) {
  const v = await loadPayslip(staff, id);
  if (v.missing) return NO;
  if (v.denied) return DENIED;
  return payslipPaper(v.paper, co);
}
async function label(id, staff, q) {
  const l = await loadJobLabel(staff, id);
  if (l.missing) return NO;
  return labelPaper(l, Math.min(50, Math.max(1, Math.floor(Number(q.n)) || 1)), co);
}
async function statement(view, staff, q) {
  const { financeAccess, financeView, loadStatement } = await import("@/lib/finance-page");
  const access = await financeAccess(staff),
    v = access && financeView(access, view);
  if (!v) return DENIED;
  return statementPaper(await loadStatement(staff, q, v), co);
}
/** A division's monthly report. */
async function report(id, staff) {
  const { loadReport } = await import("@/lib/reports-page");
  const m = /^([a-z]+)-(\d{4}-\d{2})$/.exec(id),
    r = m ? await loadReport(staff, m[1], m[2]) : null;
  if (!r || r.notFound) return NO;
  if (r.denied) return DENIED;
  return reportPaper(r, co);
}
async function books(month, staff, q) {
  const { loadBooksPage } = await import("@/lib/books-page");
  const v = await loadBooksPage(staff, { month, scope: q.scope }, { forPaper: true });
  if (v.denied || v.off) return DENIED;
  return booksPaper(v, co, q.book);
}

/* ---- Lists ---- */
const div = (d) => getDivision(d)?.name || "Head office";
const total = (rows, k) => rows.reduce((s, r) => s + (Number(k(r)) || 0), 0);
const facts = (n, scope = "The whole company") => [
  ["Entries", String(n)],
  ["Printed", today()],
  ["For", scope],
];
/** Rows with a total line under the columns in `sums`; no total when there is nothing to add up. */
const listed = (columns, rows, sums) => (rows.length ? [...rows, ...(sums ? [totalRow(columns, sums)] : [])] : []);

async function records(tab, staff) {
  const { loadRecords } = await import("@/lib/records-page");
  const v = await loadRecords(staff, { tab });
  return v.denied || v.off || v.tab !== tab ? null : v.data;
}
const OWNER = {
  in_loan: "Lent to the company",
  paid_expense: "Paid a company cost",
  out: "Took money out",
  in_capital: "Paid for shares",
  dividend: "Received a dividend",
};
const LISTS = {
  async payrun(staff, q) {
    const { loadPayRun } = await import("@/lib/payroll-page"),
      { listStaff } = await import("@/lib/queries");
    const v = await loadPayRun(staff, q.id || "-");
    if (!v.run) return null;
    const run = v.run,
      jobs = Object.fromEntries((await listStaff()).map((u) => [u.uid, positionOf(u, staff.map)]));
    const columns = ["Name", "Position", "Division", "Gross pay", "Deductions", "Net pay"],
      m = (k) => moneyText(k);
    const status = {
      draft: "Draft",
      pending_approval: "Waiting for approval",
      approved: "Approved",
      paying: "Being paid",
      paid: "Paid",
      cancelled: "Cancelled",
    };
    return {
      title: "Pay run",
      lead: run.label,
      facts: [
        ["Staff", String(run.lines.length)],
        ["Status", status[run.status] || run.status],
        ["Printed", today()],
      ],
      columns,
      left: [0, 1, 2],
      rows: listed(
        columns,
        run.lines.map((l) => [
          l.name,
          jobs[l.uid] || "–",
          div(l.division),
          m(l.calc.gross),
          m(l.calc.totalDeductions),
          m(l.calc.net),
        ]),
        { 3: m(run.totals.gross), 4: m(run.totals.deductions), 5: m(run.totals.net) }
      ),
      private: true,
      terms: "For Finance and the directors only.",
    };
  },
  async assets(staff) {
    const d = await records("assets", staff);
    if (!d) return null;
    const a = d.assets,
      columns = ["Item", "Kind", "Number", "Division", "Bought", "Cost", "Worn off", "Value now"],
      worn = (x) => Number(x.depreciatedKobo || 0) / 100,
      now = (x) => (x.status === "in_use" ? x.bookValueKobo / 100 : 0);
    return {
      title: "Asset register",
      lead: `At ${today()}`,
      facts: facts(a.length),
      columns,
      left: [0, 1, 2, 3, 4],
      rows: listed(
        columns,
        a.map((x) => [
          x.name,
          x.category,
          x.serial || "–",
          div(x.division),
          docDate(x.boughtOn),
          naira(x.cost),
          naira(worn(x)),
          x.status === "in_use" ? naira(now(x)) : "Gone",
        ]),
        { 5: naira(total(a, (x) => x.cost)), 6: naira(total(a, worn)), 7: naira(total(a, now)) }
      ),
      terms: "Everything the company owns to work with, and what it is worth in the books today.",
    };
  },
  async bills(staff) {
    const d = await records("bills", staff);
    if (!d) return null;
    const b = d.bills.filter((x) => x.status !== "void"),
      left = (x) => Number(x.amount) - Number(x.paid || 0),
      columns = ["Supplier", "What for", "Date", "Pay by", "Amount", "Paid", "Still owed"];
    return {
      title: "Supplier bills",
      lead: `At ${today()}`,
      facts: facts(b.length),
      columns,
      left: [0, 1, 2, 3],
      rows: listed(
        columns,
        b.map((x) => [
          x.supplierName,
          x.description,
          docDate(x.billDate),
          docDate(x.dueDate) || "–",
          naira(x.amount),
          naira(x.paid || 0),
          naira(left(x)),
        ]),
        { 4: naira(total(b, (x) => x.amount)), 5: naira(total(b, (x) => x.paid)), 6: naira(total(b, left)) }
      ),
      terms: "What suppliers have billed us and what we still owe them.",
    };
  },
  async loans(staff) {
    const d = await records("loans", staff);
    if (!d) return null;
    const l = d.loans,
      columns = ["Lender", "Started", "Total to pay", "Paid", "Left"],
      k = (f) => (x) => x.position[f] / 100;
    const paid = (x) => k("totalKobo")(x) - k("leftKobo")(x);
    return {
      title: "Murabaha and loans",
      lead: `At ${today()}`,
      facts: facts(l.length),
      columns,
      left: [0, 1],
      rows: listed(
        columns,
        l.map((x) => [
          x.lender,
          docDate(x.startedOn),
          naira(k("totalKobo")(x)),
          naira(paid(x)),
          naira(k("leftKobo")(x)),
        ]),
        { 2: naira(total(l, k("totalKobo"))), 3: naira(total(l, paid)), 4: naira(total(l, k("leftKobo"))) }
      ),
      terms: "Financing the company has taken and what is left to pay.",
    };
  },
  async owners(staff) {
    const d = await records("owners", staff);
    if (!d) return null;
    const o = [...d.owner].reverse(),
      put = (x) => (["in_loan", "in_capital", "paid_expense"].includes(x.type) ? Number(x.amount) : 0),
      took = (x) => (put(x) ? 0 : Number(x.amount)),
      columns = ["Date", "Owner", "What happened", "Note", "Put in", "Taken out"];
    return {
      title: "Owners’ money",
      lead: `At ${today()}`,
      facts: facts(o.length),
      columns,
      left: [0, 1, 2, 3],
      rows: listed(
        columns,
        o.map((x) => [
          docDate(x.date),
          x.owner,
          OWNER[x.type] || x.type,
          x.note || "–",
          put(x) ? naira(put(x)) : "",
          took(x) ? naira(took(x)) : "",
        ]),
        { 4: naira(total(o, put)), 5: naira(total(o, took)) }
      ),
      private: true,
      terms: "What each owner has put into the company or taken out of it.",
    };
  },
  async stock(staff) {
    const { loadInventory } = await import("@/lib/inventory-page");
    const v = await loadInventory(staff);
    if (!v.stock) return null;
    const s = v.stock,
      worth = (x) => x.quantity * x.unitCost,
      columns = ["Item", "Code", "Division", "Where it is", "Quantity", "Order again at", "Cost of one", "Worth"];
    return {
      title: "Stock list",
      lead: `At ${today()}`,
      facts: facts(s.length),
      columns,
      left: [0, 1, 2, 3],
      rows: listed(
        columns,
        s.map((x) => [
          x.name,
          x.sku || "–",
          div(x.division),
          x.location || "–",
          `${Number(x.quantity).toLocaleString("en-NG")} ${x.unit || ""}`.trim(),
          String(x.reorderLevel || "–"),
          naira(x.unitCost),
          naira(worth(x)),
        ]),
        { 7: naira(total(s, worth)) }
      ),
      terms: "Quantities as they are in the system. Count the shelves before you rely on them.",
    };
  },
  async transactions(staff, q) {
    const { transactionRows } = await import("@/lib/money-page");
    const rows = await transactionRows(staff, q);
    if (!rows) return null;
    const columns = ["Date", "Who or what", "Account", "Reference", "Status", "Money in", "Money out"],
      inn = (r) => (r.kind === "in" ? r.amount : 0),
      out = (r) => (r.kind === "out" ? -r.amount : 0);
    return {
      title: "Transactions",
      lead: rows.length ? `${dayOf(rows.at(-1).ms)} to ${dayOf(rows[0].ms)}` : today(),
      facts: facts(rows.length),
      columns,
      left: [0, 1, 2, 3, 4],
      rows: listed(
        columns,
        rows.map((r) => [
          dayOf(r.ms),
          r.kind === "move" ? `${r.name}, ${naira(Math.abs(r.amount))}` : r.name,
          r.account,
          r.ref || "–",
          r.status,
          r.kind === "in" ? naira(inn(r)) : "",
          r.kind === "out" ? naira(out(r)) : "",
        ]),
        { 5: naira(total(rows, inn)), 6: naira(total(rows, out)) }
      ),
      terms: "Money moved between our own accounts is shown but not added up.",
    };
  },
  async owed(staff) {
    const { loadInvoices } = await import("@/lib/invoices-page");
    if (!can(staff, "invoices:view")) return null;
    const v = await loadInvoices(staff);
    if (!v) return null;
    const rows = v.rows.filter((r) => r.owed > 0 && r.status !== "void").sort((a, b) => b.owed - a.owed),
      columns = ["Customer", "Invoice", "Job", "Division", "Pay by", "Invoiced", "Still owed"];
    return {
      title: "Owed to us",
      lead: `At ${today()}`,
      facts: facts(rows.length),
      columns,
      left: [0, 1, 2, 3, 4],
      rows: listed(
        columns,
        rows.map((r) => [
          r.customer || "No name",
          r.number,
          r.ref,
          r.divisionLabel || "–",
          r.dueDate ? `${docDate(r.dueDate)}${r.overdue ? ", late" : ""}` : "–",
          naira(r.total),
          naira(r.owed),
        ]),
        { 5: naira(total(rows, (r) => r.total)), 6: naira(total(rows, (r) => r.owed)) }
      ),
      empty: "Nobody owes us",
      terms: "Every invoice that is not fully paid, the largest first.",
    };
  },
  async leave(staff) {
    const { loadLeave } = await import("@/lib/people-page");
    const v = await loadLeave(staff);
    if (v.off || !v.canApprove) return null;
    const rows = [...v.mine, ...v.team].sort((a, b) => b.start.localeCompare(a.start)),
      word = { pending: "Waiting", approved: "Approved", declined: "Refused", cancelled: "Cancelled" };
    return {
      title: "Leave record",
      lead: `At ${today()}`,
      facts: facts(rows.length),
      columns: ["Name", "Kind of leave", "From", "To", "Status", "Days"],
      left: [0, 1, 2, 3, 4],
      rows: rows.map((l) => [
        l.name,
        l.typeLabel,
        docDate(l.start),
        docDate(l.end),
        word[l.status] || l.status,
        String(l.days),
      ]),
      private: true,
      terms: "Leave asked for and what was decided.",
    };
  },
  async register(staff, q) {
    const { loadGovernance } = await import("@/lib/governance-page");
    const reg = Object.hasOwn(REGISTERS, q.id || "") && REGISTERS[q.id];
    const entries = reg && (await loadGovernance(staff)).registers?.[q.id];
    if (!entries) return null;
    const f = Object.fromEntries(reg.fields.map((x) => [x.key, x])),
      num = (k) => f[k].type === "number",
      text = (k, v) =>
        v === null || v === undefined || v === ""
          ? "–"
          : num(k)
            ? /₦/.test(f[k].label)
              ? naira(v)
              : Number(v).toLocaleString("en-NG")
            : f[k].type === "date"
              ? docDate(v)
              : String(v);
    return {
      title: reg.label,
      lead: `Company register at ${today()}`,
      name: today(),
      facts: facts(entries.length),
      columns: reg.columns.map((k) => f[k].label.replace(/ \(₦\)/, "")),
      left: reg.columns.map((k, i) => (num(k) ? -1 : i)).filter((i) => i >= 0),
      rows: entries.map((e) => reg.columns.map((k) => text(k, e[k]))),
      private: reg.who === "directors",
      terms: "Kept as the law asks. Keep it the same as the CAC records.",
    };
  },
};
/** A person's positions in words. */
export const positionOf = (u, map) =>
  [...new Set((u?.assignments || []).map((a) => roleLabel(a.roleId, map)))].join(", ");

async function list(what, staff, q) {
  if (!Object.hasOwn(LISTS, what)) return NO;
  const l = await LISTS[what](staff, q);
  return l ? listPaper(l, co) : DENIED;
}

/** kinds only staff may open; the others check the customer themselves. */
const STAFF = { report, delivery, transfer, payslip, label, statement, books, list };
const OPEN = { quote, invoice, donation, customer };

/** The paper at /api/papers/<kind>/<id>, or { status, error }. q: the rest of the address. */
export async function loadPaper(kind, id, q = {}) {
  if (Object.hasOwn(OPEN, kind)) return OPEN[kind](id, q);
  if (!Object.hasOwn(STAFF, kind)) return NO;
  const staff = await worker();
  if (!staff) return { status: 401, error: "Sign in to open this paper." };
  return STAFF[kind](id, staff, q);
}
