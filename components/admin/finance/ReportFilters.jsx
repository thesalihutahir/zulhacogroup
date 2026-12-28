"use client";
import { useRouter } from "@/lib/navigation";
import { Select } from "@/components/ui/forms";
import PaperButtons from "@/components/docs/PaperButtons";

export default function ReportFilters({ view, from, to, division, months, divisions, canGroup }) {
  const router = useRouter();
  const go = (patch) => {
    const q = new URLSearchParams({ view, from, to, division: division || "", ...patch });
    router.push(`/admin/finance?${q.toString()}`);
  };
  const mo = months.map((m) => ({ value: m.value, label: m.label }));
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end print:hidden">
      <Select
        value={division || ""}
        onChange={(v) => go({ division: v })}
        ariaLabel="Division"
        options={[
          ...(canGroup ? [{ value: "", label: "Group (all divisions)" }] : []),
          ...divisions.map((d) => ({ value: d.slug, label: d.name })),
        ]}
      />
      <Select value={from} onChange={(v) => go({ from: v })} ariaLabel="From month" options={mo} />
      <Select value={to} onChange={(v) => go({ to: v })} ariaLabel="To month" options={mo} />
      <PaperButtons
        href={`/api/papers/statement/${view}?${new URLSearchParams({ from, to, division: division || "" })}`}
      />
    </div>
  );
}
