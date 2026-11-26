import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { listRequests } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { businessMinutesBetween } from "@/lib/hours";
import { REQUEST_STATUS } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { divisions } from "@/lib/content";
import { Badge } from "@/components/ui";

export const metadata = { title: "Requests" };
export default async function Requests({ searchParams }) {
  const staff = await requireStaff("requests:read");
  const q = await searchParams;
  const [all, s] = await Promise.all([listRequests(staff), getSettings()]);
  const rows = all.filter((r) => (!q?.status || r.status === q.status) && (!q?.division || r.division === q.division));
  const now = Date.now();
  return (
    <div className="space-y-4">
      <h1 className="!text-3xl">Requests</h1>
      <form className="flex flex-wrap gap-2"><select name="status" defaultValue={q?.status || ""} className="input !w-auto"><option value="">All statuses</option>{Object.entries(REQUEST_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select name="division" defaultValue={q?.division || ""} className="input !w-auto"><option value="">All divisions</option>{[...divisions, { slug: "group", name: "General" }].map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}</select><button className="btn btn-sm">Filter</button></form>
      <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Ref</th><th>Customer</th><th>Division / service</th><th>Status</th><th>Assigned</th><th>Waiting</th><th>Received</th></tr></thead>
        <tbody>{rows.map((r) => {
          const waiting = r.status === "new" && !r.firstResponseAt ? Math.round(businessMinutesBetween(r.createdMs, now, s.schedule)) : null;
          return (<tr key={r.id}><td><Link className="underline" href={`/admin/requests/${r.id}`}>{r.ref}</Link></td><td>{r.contact?.name}<br /><span className="text-slate">{r.contact?.phone}</span></td><td>{r.divisionLabel}<br /><span className="text-slate">{r.serviceTitle}</span></td>
            <td><Badge>{REQUEST_STATUS[r.status]}</Badge></td><td>{r.assignedName || "–"}</td><td>{waiting === null ? "–" : <Badge tone={waiting >= s.responseTargetMinutes ? "bad" : waiting >= s.warnAfterMinutes ? "warn" : "ok"}>{waiting} min</Badge>}</td><td>{fmtDate(r.createdMs)}</td></tr>);
        })}</tbody></table>{!rows.length && <p className="p-3 text-slate">No requests match.</p>}</div>
    </div>
  );
}
