"use client";
import { useRouter } from "next/navigation";
import { Tabs } from "@/components/ui/nav";

export default function LensTabs({ lenses, current }) {
  const router = useRouter();
  if (lenses.length < 2) return null;
  return (
    <Tabs
      tabs={lenses.map((l) => ({ id: l.id, label: l.label }))}
      value={current}
      onChange={(id) => router.push(`/admin?view=${encodeURIComponent(id)}`)}
      className="mb-6"
    />
  );
}
