import Link from "next/link";
import { notFound } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { SCHEMAS } from "@/lib/schema";
import { divisions } from "@/lib/content";
import ContentForm from "@/components/admin/ContentForm";

export const metadata = { title: "Edit content" };
export default async function ContentEdit({ params }) {
  const { type, id } = await params;
  const schema = SCHEMAS[type];
  if (!schema) notFound();
  const staff = await requireStaff("content:edit");
  let initial = {};
  if (id !== "new") {
    const d = await db().collection(type).doc(id).get();
    if (!d.exists) notFound();
    initial = snap(d);
  }
  const canPublish = can(staff, "content:publish", initial.division || null);
  return (
    <div className="space-y-4">
      <Link href={`/admin/content/${type}`} className="text-sm underline">
        ← {schema.label}
      </Link>
      <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">
        {id === "new" ? `New ${schema.label.toLowerCase()} item` : "Edit"}
      </h1>
      <ContentForm
        type={type}
        id={id}
        initial={initial}
        canPublish={canPublish}
        divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
      />
    </div>
  );
}
