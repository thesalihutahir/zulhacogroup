import { notFound } from "next/navigation";
import PageHead from "@/components/shell/PageHead";
import { requireStaff } from "@/lib/session";
import { loadContentItem } from "@/lib/content-page";
import ContentForm from "@/components/admin/ContentForm";
import { loadWorkItem } from "@/lib/work-page";
import WorkForm from "@/components/admin/work/WorkForm";

export const metadata = { title: "Edit content" };
export default async function ContentEdit({ params }) {
  const { type, id } = await params;
  const staff = await requireStaff("content:edit");
  if (type === "portfolio") {
    const w = await loadWorkItem(staff, id);
    if (!w) notFound();
    return (
      <div className="space-y-4">
        <PageHead title={id === "new" ? "Add finished work" : "Edit work"} backOnWide />
        <WorkForm key={id} id={id} {...w} />
      </div>
    );
  }
  const d = await loadContentItem(staff, type, id);
  if (!d) notFound();
  const { schema, initial, canPublish, divisions } = d;
  return (
    <div className="space-y-4">
      <PageHead title={id === "new" ? `Add to ${schema.label.toLowerCase()}` : "Edit"} sub={schema.label} />
      <ContentForm type={type} id={id} initial={initial} canPublish={canPublish} divisions={divisions} />
    </div>
  );
}
