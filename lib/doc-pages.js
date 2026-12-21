import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { siteUrl } from "@/lib/api";
import { getDivision } from "@/lib/content";
import { dayOf } from "@/lib/doc-parts";
import { verifyUrl, shortCode } from "@/lib/verify";
import { fmtDate, naira } from "@/lib/format";

/** A job label's contents: the division, the reference, four lines and the link its QR code opens.
 *  Returns { missing } when the order does not exist or the person may not see it. */
export async function loadJobLabel(staff, id) {
  const o = snap(await db().collection("orders").doc(id).get());
  if (!o || !can(staff, "orders:view", o.division)) return { missing: true };
  const world = ["prints", "multimedia", "apparel", "aid"].includes(o.division) ? o.division : "group";
  const r = o.requestId ? snap(await db().collection("requests").doc(o.requestId).get()) : null;
  const readyAt = [...(o.history || [])].reverse().find((h) => h.to === "ready")?.at;
  return {
    id: o.id,
    world,
    name: getDivision(o.division)?.name || "Zulhaco Group",
    ref: o.ref,
    lines: [
      ["Client", o.customer?.name || "–"],
      ["Phone", o.customer?.phone || "–"],
      ["Job", r?.serviceTitle || o.divisionLabel || "–"],
      ["Ready", readyAt ? dayOf(readyAt) : "Not yet"],
    ],
    url: `${siteUrl()}/admin/orders/${o.id}`,
  };
}

const k = (m) => m / 100;

/** A payslip as DocumentLayout's props plus its deductions. Returns { missing } or { denied } (someone else's
 *  payslip without payroll:view_all). */
export async function loadPayslip(staff, id) {
  const d = await db().collection("payslips").doc(id).get();
  if (!d.exists) return { missing: true };
  const p = snap(d);
  if (p.uid !== staff.uid && !can(staff, "payroll:view_all")) return { denied: true };
  const c = p.calc;
  const earnings = [
    ["Basic pay", k(c.basic)],
    ...(p.allowances || []).map((a) => [a.label, a.amount]),
    ...(p.adjustments || []).filter((a) => a.kind === "earning").map((a) => [a.label, a.amount]),
  ];
  return {
    back: p.uid === staff.uid ? "/admin/me/pay" : `/admin/payroll/${p.runId}`,
    doc: {
      division: p.division,
      title: "Payslip",
      file: `Payslip_${p.name}_${p.label}`,
      subtitle: p.label,
      panel: [
        ["Pay date", p.paidAt ? fmtDate(p.paidAt).split(",")[0] : "Pending"],
        ["Status", p.status === "paid" ? "Paid" : "Approved"],
        [
          "Charged to",
          p.division === "group" || !p.division
            ? "Head office"
            : p.division.charAt(0).toUpperCase() + p.division.slice(1),
        ],
      ],
      to: { label: "Employee", lines: [p.name] },
      boxes: [
        ["Gross pay", naira(k(c.gross))],
        ["Net pay", naira(k(c.net))],
      ],
      qr: {
        url: verifyUrl("p", p.id),
        caption: "Scan to check this payslip is genuine (amounts are not shown)",
        code: shortCode("p", p.id).split(" · ")[1],
      },
      columns: ["Earnings", "Amount"],
      rows: earnings.map(([l, v]) => [l, naira(v)]),
      totals: [["Gross pay", k(c.gross), true]],
      thanks: "Private and confidential",
      terms: "Keep this payslip for your records. Speak to Finance if anything looks wrong.",
    },
    deductions: c.deductions.map((x) => [x.label, naira(k(x.amount))]),
    net: k(c.net),
  };
}
