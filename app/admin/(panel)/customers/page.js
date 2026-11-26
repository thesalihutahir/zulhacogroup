import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Customers" };
export default async function Customers() {
  await requireStaff("customers:read");
  const s = await db().collection("customers").limit(500).get();
  const rows = s.docs.map(snap).sort((a, b) => (b.lastRequestAt || 0) - (a.lastRequestAt || 0));
  return (
    <div className="space-y-4"><h1 className="!text-3xl">Customers</h1>
      <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Organisation</th><th>City</th><th>Last request</th></tr></thead>
        <tbody>{rows.map((c) => <tr key={c.id}><td>{c.name || "–"}</td><td>{c.email}</td><td>{c.phone || "–"}</td><td>{c.organisation || "–"}</td><td>{c.city || "–"}</td><td>{c.lastRequestAt ? fmtDate(c.lastRequestAt) : "–"}</td></tr>)}</tbody></table>{!rows.length && <p className="p-3 text-slate">No customers yet.</p>}</div></div>
  );
}
