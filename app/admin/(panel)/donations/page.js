import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { fmtDate, naira } from "@/lib/format";
import { Badge } from "@/components/ui";

export const metadata = { title: "Donations" };
export default async function Donations() {
  await requireStaff("donations:read");
  const s = await db().collection("donations").orderBy("createdAt", "desc").limit(200).get();
  const rows = s.docs.map(snap);
  const total = rows.filter((r) => r.status === "success").reduce((a, r) => a + r.amount, 0);
  return (
    <div className="space-y-4"><h1 className="!text-3xl">Donations (Zulhaco Aid)</h1><p className="text-slate">Confirmed total (latest 200): <strong>{naira(total)}</strong>. Record how each donation is used; donations should be properly authorised, recorded and reported.</p>
      <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Date</th><th>Reference</th><th>Donor</th><th>Amount</th><th>Status</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td>{fmtDate(r.createdAt)}</td><td>{r.reference}</td><td>{r.anonymous ? "Anonymous" : r.name || r.email}</td><td>{naira(r.amount)}</td><td><Badge tone={r.status === "success" ? "ok" : r.status === "pending" ? "warn" : "bad"}>{r.status}</Badge></td></tr>)}</tbody></table>{!rows.length && <p className="p-3 text-slate">No donations yet.</p>}</div></div>
  );
}
