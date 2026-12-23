import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadContentItem } from "@/lib/content-page";
import ContentForm from "@/components/admin/ContentForm";

export const metadata = { title: "Edit content" };
export default async function ContentEdit({ params }) {
  const { type, id } = await params;
  const d = await loadContentItem(await requireStaff("content:edit"), type, id);
  if (!d) notFound();
  const { schema, initial, canPublish, divisions } = d;
  return (
    <div className="space-y-4">
      <Link href={`/admin/content/${type}`} className="text-sm underline">
        ← {schema.label}
      </Link>
      <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
        {id === "new" ? `New ${schema.label.toLowerCase()} item` : "Edit"}
      </h1>
      <ContentForm type={type} id={id} initial={initial} canPublish={canPublish} divisions={divisions} />
    </div>
  );
}
