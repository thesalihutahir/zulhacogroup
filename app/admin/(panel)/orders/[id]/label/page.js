import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { qrSvg } from "@/lib/qr";
import { loadJobLabel } from "@/lib/doc-pages";
import PrintButton from "@/components/docs/PrintButton";

export const metadata = { title: "Job label" };

/** A small label to stick on finished work. Staff scan it to open the job. */
export default async function JobLabel({ params }) {
  const staff = await requireStaff("orders:view");
  const { id } = await params;
  const l = await loadJobLabel(staff, id);
  if (l.missing) notFound();
  const qr = await qrSvg(l.url);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-muted">Print on a 100 × 150 mm label, or on A4 and cut it out.</p>
        <PrintButton label="Print label" download={false} />
      </div>
      <div className="doc job-label" data-doc={l.world} data-type="label">
        <div className="job-label-brand">
          <img src={`/brand/logo-${l.world}.svg`} alt="" width="28" height="28" />
          <span>{l.name}</span>
        </div>
        <p className="job-label-ref">{l.ref}</p>
        <dl>{l.lines.map(([a, b]) => [<dt key={a + "t"}>{a}</dt>, <dd key={a + "d"}>{b}</dd>])}</dl>
        <div className="job-label-qr" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="job-label-note">Scan to open this job</p>
      </div>
    </div>
  );
}
