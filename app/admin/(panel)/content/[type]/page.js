import Link from "next/link";
import { notFound } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { SCHEMAS } from "@/lib/schema";
import { divisions } from "@/lib/content";
import { Badge } from "@/components/ui";

export const metadata = { title: "Content" };
export default async function ContentList({ params }) {
  const { type } = await params;
  const schema = SCHEMAS[type];
  if (!schema) notFound();
  await requireStaff("content:edit");
  const s = await db().collection(type).limit(300).get();
  const rows = s.docs.map(snap).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a[schema.titleKey]).localeCompare(String(b[schema.titleKey])));
  const dn = (slug) => divisions.find((d) => d.slug === slug)?.name || (slug === "group" ? "Group" : "");
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="!text-3xl">{schema.label}</h1><Link className="btn btn-cta btn-sm" href={`/admin/content/${type}/new`}>+ New</Link></div>
      {type === "services" && !rows.length && <p className="card text-slate">No services saved yet. The public site is currently showing the default service names from your company profile. Add services here to replace them with full descriptions and images.</p>}
      <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Title</th>{schema.fields.some((f) => f.key === "division") && <th>Division</th>}<th>Status</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td><Link className="underline" href={`/admin/content/${type}/${r.id}`}>{r[schema.titleKey] || "(untitled)"}</Link></td>{schema.fields.some((f) => f.key === "division") && <td>{dn(r.division)}</td>}<td><Badge tone={r.published ? "ok" : "warn"}>{r.published ? "Published" : "Draft"}</Badge></td></tr>)}</tbody></table>{!rows.length && <p className="p-3 text-slate">Nothing here yet.</p>}</div>
    </div>
  );
}
