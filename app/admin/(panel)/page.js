import Link from "next/link";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { listRequests, listOrders } from "@/lib/queries";
import { visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { businessMinutesBetween } from "@/lib/hours";
import { REQUEST_STATUS, ORDER_STATUS } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { Badge } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }) {
  const staff = await requireStaff();
  const [reqs, orders, settings, pend] = await Promise.all([
    listRequests(staff), listOrders(staff).catch(() => []), getSettings(), db().collection("quotes").where("status", "==", "pending_approval").get(),
  ]);
  const vis = visibleDivisions(staff, "requests:read");
  const pending = pend.docs.map(snap).filter((q) => !vis || vis.includes(q.division));
  const now = Date.now();
  const fresh = reqs.filter((r) => r.status === "new");
  const overdue = fresh.filter((r) => !r.firstResponseAt && businessMinutesBetween(r.createdMs, now, settings.schedule) >= settings.responseTargetMinutes);
  const active = orders.filter((o) => !["completed", "cancelled"].includes(o.status));
  const times = reqs.filter((r) => r.firstResponseMs && r.createdMs).slice(0, 50).map((r) => (r.firstResponseMs - r.createdMs) / 60000);
  const avg = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;
  const stats = [["New requests", fresh.length, "/admin/requests?status=new"], ["Overdue (no response)", overdue.length, "/admin/requests?status=new"], ["Quotes awaiting approval", pending.length, "/admin/requests"], ["Active orders", active.length, "/admin/orders"]];
  const byDiv = {}; reqs.filter((r) => !["closed", "lost", "converted"].includes(r.status)).forEach((r) => { byDiv[r.divisionLabel] = (byDiv[r.divisionLabel] || 0) + 1; });
  return (
    <div className="space-y-6">
      {(await searchParams)?.denied && <p className="rounded-lg bg-cta/30 p-3">You do not have access to that page.</p>}
      <h1 className="!text-3xl">Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{stats.map(([l, n, h]) => <Link key={l} href={h} className="card no-underline"><p className="text-3xl">{n}</p><p className="text-slate">{l}</p></Link>)}</div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card"><h3 className="mb-2">Open requests by division</h3>{Object.keys(byDiv).length ? <ul>{Object.entries(byDiv).map(([k, v]) => <li key={k} className="flex justify-between border-b border-ink/10 py-1"><span>{k}</span><strong>{v}</strong></li>)}</ul> : <p className="text-slate">Nothing open.</p>}</div>
        <div className="card"><h3 className="mb-2">First-response time</h3><p className="text-3xl">{avg === null ? "–" : `${avg} min`}</p><p className="text-sm text-slate">Average (clock minutes) over the last {times.length} answered requests. Target: {settings.responseTargetMinutes} working minutes.</p></div>
      </div>
      <div className="card overflow-x-auto"><h3 className="mb-3">Latest requests</h3>
        <table className="table"><thead><tr><th>Ref</th><th>Customer</th><th>Division</th><th>Status</th><th>Received</th></tr></thead>
          <tbody>{reqs.slice(0, 8).map((r) => <tr key={r.id}><td><Link className="underline" href={`/admin/requests/${r.id}`}>{r.ref}</Link></td><td>{r.contact?.name}</td><td>{r.divisionLabel}</td><td><Badge>{REQUEST_STATUS[r.status]}</Badge></td><td>{fmtDate(r.createdMs)}</td></tr>)}</tbody></table></div>
    </div>
  );
}
