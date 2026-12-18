import { redirect } from "next/navigation";

// The statements now live on the Finance page as tabs. Old links and bookmarks keep working.
export default async function OldReports({ searchParams }) {
  const q = await searchParams,
    out = new URLSearchParams();
  for (const k of ["view", "from", "to", "division"]) if (q?.[k]) out.set(k, String(q[k]));
  if (!out.get("view")) out.set("view", "pl");
  redirect(`/admin/finance?${out.toString()}`);
}
