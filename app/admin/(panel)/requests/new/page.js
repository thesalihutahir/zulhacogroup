import { redirect } from "next/navigation";

export default async function OldNewRequest({ searchParams }) {
  const q = new URLSearchParams((await searchParams) || {});
  redirect(`/admin/jobs/new${q.size ? `?${q}` : ""}`);
}
