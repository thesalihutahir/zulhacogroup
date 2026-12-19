import Link from "next/link";
import { notFound } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { SCHEMAS } from "@/lib/schema";
import { divisions } from "@/lib/content";
import { Badge, Button, DataTable, EmptyState } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Content" };
export default async function ContentList({ params }) {
  const { type } = await params;
  const schema = SCHEMAS[type];
  if (!schema) notFound();
  await requireStaff("content:edit");
  const s = await db().collection(type).limit(300).get();
  const rows = s.docs
    .map(snap)
    .sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a[schema.titleKey]).localeCompare(String(b[schema.titleKey]))
    );
  const hasDiv = schema.fields.some((f) => f.key === "division");
  const dn = (slug) => divisions.find((d) => d.slug === slug)?.name || (slug === "group" ? "Group" : "");
  const columns = [
    {
      key: "title",
      label: "Title",
      render: (r) => (
        <Link href={`/admin/content/${type}/${r.id}`} className="underline">
          {r[schema.titleKey] || "(untitled)"}
        </Link>
      ),
    },
    ...(hasDiv ? [{ key: "division", label: "Division", render: (r) => dn(r.division) }] : []),
    {
      key: "published",
      label: "Status",
      render: (r) => (
        <Badge tone={r.published ? "success" : "warning"} dot>
          {r.published ? "Published" : "Draft"}
        </Badge>
      ),
    },
  ];
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">{schema.label}</h1>
        <Button href={`/admin/content/${type}/new`} icon="plus" size="sm">
          New
        </Button>
      </div>
      {type === "services" && !rows.length && (
        <p className="rounded-2xl bg-info-bg p-4 text-info-fg">
          No services saved yet. The public site is showing the default service names from your company profile. Add
          services here to give them full descriptions and photos.
        </p>
      )}
      <DataTable
        columns={columns}
        rows={rows}
        empty={
          <EmptyState icon="file" title="Nothing here yet">
            Create the first item.
          </EmptyState>
        }
      />
    </div>
  );
}
