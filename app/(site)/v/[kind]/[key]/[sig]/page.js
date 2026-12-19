import { db, snap } from "@/lib/firebase-admin";
import { getStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { sigOk, KINDS } from "@/lib/verify";
import { getDivision } from "@/lib/content";
import { naira } from "@/lib/format";
import { dayOf } from "@/lib/doc-parts";
import { ORDER_STATUS } from "@/lib/constants";
import { Icon } from "@/components/ui/core";
import CollectButton from "@/components/docs/CollectButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check a document", robots: { index: false, follow: false } };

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

function Shell({ ok, title, sub, rows = [], children, paper = true }) {
  return (
    <div className="wrap pb-12 pt-8">
      <div className="mx-auto max-w-md space-y-4">
        <div className={`rounded-card p-5 ${ok ? "bg-success-bg text-success-fg" : "bg-danger-bg text-danger-fg"}`}>
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Icon name={ok ? "check" : "alert"} size={20} />
            {title}
          </p>
          {sub && <p className="mt-1 text-sm">{sub}</p>}
        </div>
        {rows.length > 0 && (
          <dl className="divide-y divide-line rounded-card bg-card px-5 shadow-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {children}
        {paper && (
          <p className="text-sm text-muted">
            If anything here differs from the paper you hold, the paper has been changed. Call us on the numbers on our
            Contact page.
          </p>
        )}
      </div>
    </div>
  );
}

export default async function Verify({ params }) {
  const { kind, key: raw, sig } = await params;
  const key = decodeURIComponent(raw);
  const bad = (
    <Shell
      ok={false}
      title="We can't confirm this"
      sub="This code does not match any document we issued. Treat the paper with care."
    />
  );
  if (!sigOk(kind, key, sig)) return bad;

  if (kind === "r") {
    const inv = await one("invoices", "number", key);
    if (!inv || !(inv.paid > 0)) return bad;
    return (
      <Shell
        ok
        title="Genuine receipt"
        sub={`Issued by ${divName(inv.division)}, a division of Zulhaco Horizon Ltd.`}
        rows={[
          ["Receipt no.", inv.number.replace(/^INV/, "RCT")],
          ["For invoice", inv.number],
          ["Received from", short(inv.customer?.name)],
          ["Total received", naira(inv.paid)],
          ["Invoice status", inv.status === "paid" ? "Paid in full" : inv.status === "void" ? "Void" : "Part paid"],
        ]}
      />
    );
  }
  if (kind === "c") {
    const cn = await one("creditNotes", "number", key);
    if (!cn) return bad;
    return (
      <Shell
        ok
        title="Genuine credit note"
        sub="Issued by Zulhaco Horizon Ltd."
        rows={[
          ["Credit note no.", cn.number],
          ["Against invoice", cn.invoiceNumber || "–"],
          ["Amount", naira(cn.total)],
          ["Date", dayOf(cn.createdAt) || "–"],
        ]}
      />
    );
  }
  if (kind === "p") {
    const d = await db().collection("payslips").doc(key).get();
    if (!d.exists) return bad;
    const p = snap(d);
    return (
      <Shell
        ok
        title="Genuine payslip"
        sub="Amounts are not shown here. Ask the employee for the payslip itself."
        rows={[
          ["Employee", p.name],
          ["Period", p.label],
          ["Employer", `Zulhaco Horizon Ltd${p.division && p.division !== "group" ? ` (${divName(p.division)})` : ""}`],
          ["Status", p.status === "paid" ? "Paid" : "Approved, not yet paid"],
        ]}
      />
    );
  }
  // o: the collection code a client shows when picking up a finished job.
  const o = await one("orders", "ref", key);
  if (!o) return bad;
  const staff = await getStaff();
  const mayEdit = staff && can(staff, "orders:edit", o.division);
  const done = ["delivered", "completed"].includes(o.status);
  return (
    <Shell
      ok
      paper={false}
      title={`Collection code for ${o.ref}`}
      sub={
        mayEdit
          ? "Check the client's name, then confirm the handover."
          : "Show this code at our office when you collect your job."
      }
      rows={
        mayEdit
          ? [
              ["Client", o.customer?.name || o.customerEmail],
              ["Division", divName(o.division)],
              ["Status", ORDER_STATUS[o.status] || o.status],
              ["Balance", o.total > (o.paid || 0) ? naira(o.total - (o.paid || 0)) : "Paid"],
            ]
          : [["Job", o.ref]]
      }
    >
      {mayEdit &&
        (done ? (
          <p className="text-sm text-muted">This job is already marked as collected.</p>
        ) : o.status !== "ready" ? (
          <p className="text-sm text-muted">This job is not marked Ready yet, so it cannot be handed over from here.</p>
        ) : (
          <>
            {o.total > (o.paid || 0) && (
              <p className="rounded-card bg-warning-bg p-4 text-sm text-warning-fg">
                There is still {naira(o.total - (o.paid || 0))} to pay. Collect it before handing over.
              </p>
            )}
            <CollectButton id={o.id} />
          </>
        ))}
    </Shell>
  );
}
