import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadMatch } from "@/lib/bank";
import MatchDesk from "@/components/admin/money/MatchDesk";

export const dynamic = "force-dynamic";
export const metadata = { title: "Match with the bank" };
export default async function Match({ searchParams }) {
  const v = await loadMatch(await requireStaff("finance:reconcile"), (await searchParams) || {});
  if (!v) redirect("/admin");
  return <MatchDesk key={v.account} {...v} />;
}
