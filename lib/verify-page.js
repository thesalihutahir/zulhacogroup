import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { sigOk } from "@/lib/verify";
import { getDivision } from "@/lib/content";
import { naira } from "@/lib/format";
import { dayOf } from "@/lib/doc-parts";
import { ORDER_STATUS } from "@/lib/constants";
import { handoverCard } from "@/lib/counter";
import { getTransfer } from "@/lib/transfers";
import { slipStatus } from "@/lib/core/transfers.js";

const one = async (col, field, value) => {
  const s = await db().collection(col).where(field, "==", value).limit(1).get();
  return s.empty ? null : snap(s.docs[0]);
};
/** First name and the first letter of the last name: enough to match, without showing a stranger the full name. */
const short = (n = "") => {
  const [a, ...rest] = String(n).trim().split(/\s+/);
  return rest.length ? `${a} ${rest[rest.length - 1][0]}.` : a || "–";
};
const divName = (slug) => getDivision(slug)?.name || "Zulhaco Group";

const BAD = {
  ok: false,
  title: "We can't confirm this",
  sub: "This code does not match any document we issued. Treat the paper with care.",
  rows: [],
  paper: true,
};

const mayHandOver = (staff, division) => can(staff, "orders:handover", division) || can(staff, "orders:edit", division);
/** The handover box: the job's state and what is owed. `receipt`: the invoice number when a receipt was scanned. */
function collectFor(o, staff, receipt) {
  if (!staff || !mayHandOver(staff, o.division)) return null;
  const c = handoverCard(o);
  return { id: o.id, jobId: c.id, state: c.state, owed: c.owed ? naira(c.owed) : null, receipt };
}

/**
 * What a check code (/v/{kind}/{key}/{sig}) shows: the website's check page and /api/app/verify both use this.
 * `staff` (or null) decides whether the collection code shows the handover. `collect` is set for staff who may
 * hand over: { id, state: "done" | "not_ready" | "ready", owed } (owed is display text or null).
 */
export async function checkCode(kind, key, sig, staff) {
  if (!sigOk(kind, key, sig)) return BAD;
  if (kind === "r") {
    const inv = await one("invoices", "number", key);
    if (!inv || !(inv.paid > 0)) return BAD;
    // A receipt also works as the collection code: staff who may hand over see the job it paid for.
    const od = staff ? await db().collection("orders").doc(inv.orderId).get() : null;
    return {
      ok: true,
      paper: true,
      collect: od?.exists ? collectFor(snap(od), staff, inv.number) : null,
      title: "Genuine receipt",
      sub: `Issued by ${divName(inv.division)}, a division of Zulhaco Horizon Ltd.`,
      rows: [
        ["Receipt no.", inv.number.replace(/^INV/, "RCT")],
        ["For invoice", inv.number],
        ["Received from", short(inv.customer?.name)],
        ["Total received", naira(inv.paid)],
        ["Invoice status", inv.status === "paid" ? "Paid in full" : inv.status === "void" ? "Void" : "Part paid"],
      ],
    };
  }
  if (kind === "c") {
    const cn = await one("creditNotes", "number", key);
    if (!cn) return BAD;
    return {
      ok: true,
      paper: true,
      title: "Genuine credit note",
      sub: "Issued by Zulhaco Horizon Ltd.",
      rows: [
        ["Credit note no.", cn.number],
        ["Against invoice", cn.invoiceNumber || "–"],
        ["Amount", naira(cn.total)],
        ["Date", dayOf(cn.createdAt) || "–"],
      ],
    };
  }
  if (kind === "p") {
    const d = await db().collection("payslips").doc(key).get();
    if (!d.exists) return BAD;
    const p = snap(d);
    return {
      ok: true,
      paper: true,
      title: "Genuine payslip",
      sub: "Amounts are not shown here. Ask the employee for the payslip itself.",
      rows: [
        ["Employee", p.name],
        ["Period", p.label],
        ["Employer", `Zulhaco Horizon Ltd${p.division && p.division !== "group" ? ` (${divName(p.division)})` : ""}`],
        ["Status", p.status === "paid" ? "Paid" : "Approved, not yet paid"],
      ],
    };
  }
  if (kind === "t") {
    const t = await getTransfer(key);
    if (!t || !t.sentMs) return BAD;
    return {
      ok: true,
      paper: true,
      title: "Genuine payment slip",
      sub: "Sent by Zulhaco Horizon Ltd.",
      rows: [
        ["Transfer number", t.number],
        ["Paid to", short(t.to.accountName)],
        ["Amount", naira(t.amountKobo / 100)],
        ["Date", dayOf(t.sentMs)],
        ["Status", slipStatus(t.status)],
      ],
    };
  }
  if (kind === "g") {
    const d = await db().collection("donations").doc(key).get();
    if (!d.exists || d.data().status !== "success") return BAD;
    const g = snap(d);
    return {
      ok: true,
      paper: true,
      title: "Genuine donation receipt",
      sub: "Issued by Zulhaco Aid, a division of Zulhaco Horizon Ltd.",
      rows: [
        ["Received from", g.anonymous ? "Anonymous" : short(g.name || "Donor")],
        ["Amount", naira(g.amount)],
        ["For", g.fund || "General"],
        ["Date", dayOf(g.createdAt)],
      ],
    };
  }
  // o: the collection code a client shows when picking up a finished job.
  const o = await one("orders", "ref", key);
  if (!o) return BAD;
  const mayEdit = !!staff && mayHandOver(staff, o.division);
  const owedNum = o.total > (o.paid || 0) ? o.total - (o.paid || 0) : 0;
  return {
    ok: true,
    paper: false,
    title: `Collection code for ${o.ref}`,
    sub: mayEdit
      ? "Check the client's name, then confirm the handover."
      : "Show this code at our office when you collect your job.",
    rows: mayEdit
      ? [
          ["Client", o.customer?.name || o.customerEmail],
          ["Division", divName(o.division)],
          ["Status", ORDER_STATUS[o.status] || o.status],
          ["Balance", owedNum ? naira(owedNum) : "Paid"],
        ]
      : [["Job", o.ref]],
    collect: collectFor(o, staff, null),
  };
}
