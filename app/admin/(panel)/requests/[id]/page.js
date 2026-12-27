import { redirect } from "next/navigation";

/** Old links (emails, notifications) open the job. */
export default async function OldRequest({ params }) {
  redirect(`/admin/jobs/${(await params).id}`);
}
