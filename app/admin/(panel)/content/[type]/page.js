import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadContentList } from "@/lib/content-page";
import { Badge, Button, DataTable, EmptyState } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Content" };
export default async function ContentList({ params }) {
  const { type } = await params;
  await requireStaff("content:edit");
  const list = await loadContentList(type);
  if (!list) notFound();
  const { rows } = list;
  const columns = [
    {
      key: "title",
      label: "Title",
      render: (r) => (
        <Link href={`/admin/content/${type}/${r.id}`} className="underline">
          {r.title}
        </Link>
      ),
    },
    ...(list.hasDivision ? [{ key: "division", label: "Division", render: (r) => r.division }] : []),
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
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          {list.label}
        </h1>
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
