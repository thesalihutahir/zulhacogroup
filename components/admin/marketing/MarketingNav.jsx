"use client";
import { usePathname, useRouter } from "next/navigation";
import { Tabs } from "@/components/ui/nav";

export default function MarketingNav({ tabs }) {
  const path = usePathname() || "",
    router = useRouter();
  const current =
    tabs
      .filter((t) => path === t.href || path.startsWith(t.href + "/"))
      .sort((a, b) => b.href.length - a.href.length)[0]?.id || tabs[0].id;
  return (
    <Tabs
      tabs={tabs.map((t) => ({ id: t.id, label: t.label }))}
      value={current}
      onChange={(id) => router.push(tabs.find((t) => t.id === id).href)}
      className="mb-6"
    />
  );
}
