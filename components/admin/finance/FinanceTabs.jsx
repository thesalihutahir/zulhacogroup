"use client";
import { useRouter } from "next/navigation";
import { Tabs } from "@/components/ui/nav";

/** Overview and the three statements, as tabs on the one Finance page. */
export default function FinanceTabs({ tabs, current }) {
  const router = useRouter();
  if (tabs.length < 2) return null;
  return (
    <Tabs
      tabs={tabs}
      value={current}
      onChange={(id) => router.push(id === "overview" ? "/admin/finance" : `/admin/finance?view=${id}`)}
      className="print:hidden"
    />
  );
}
