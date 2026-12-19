import { notFound } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { siteUrl } from "@/lib/api";
import { qrSvg } from "@/lib/qr";
import { getDivision } from "@/lib/content";
import { dayOf } from "@/lib/doc-parts";
import PrintButton from "@/components/docs/PrintButton";

export const metadata = { title: "Job label" };

/** A small label to stick on finished work. Staff scan it to open the job. */
export default async function JobLabel({ params }) {
  const staff = await requireStaff("orders:view");
  const { id } = await params;
  const o = snap(await db().collection("orders").doc(id).get());
  if (!o || !can(staff, "orders:view", o.division)) notFound();
  const w = ["prints", "multimedia", "apparel", "aid"].includes(o.division) ? o.division : "group";
  const r = o.requestId ? snap(await db().collection("requests").doc(o.requestId).get()) : null;
  const readyAt = [...(o.history || [])].reverse().find((h) => h.to === "ready")?.at;
  const qr = await qrSvg(`${siteUrl()}/admin/orders/${o.id}`);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-muted">Print on a 100 × 150 mm label, or on A4 and cut it out.</p>
        <PrintButton label="Print label" download={false} />
      </div>
      <div className="doc job-label" data-doc={w} data-type="label">
        <div className="job-label-brand">
          <img src={`/brand/logo-${w}.svg`} alt="" width="28" height="28" />
          <span>{getDivision(o.division)?.name || "Zulhaco Group"}</span>
        </div>
        <p className="job-label-ref">{o.ref}</p>
        <dl>
          <dt>Client</dt>
          <dd>{o.customer?.name || "–"}</dd>
          <dt>Phone</dt>
          <dd>{o.customer?.phone || "–"}</dd>
          <dt>Job</dt>
          <dd>{r?.serviceTitle || o.divisionLabel || "–"}</dd>
          <dt>Ready</dt>
          <dd>{readyAt ? dayOf(readyAt) : "Not yet"}</dd>
        </dl>
        <div className="job-label-qr" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="job-label-note">Scan to open this job</p>
      </div>
    </div>
  );
}
