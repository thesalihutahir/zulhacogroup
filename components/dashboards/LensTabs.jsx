import { Segmented } from "@/components/ui/app";

/** Dashboard views (group, finance, each division, queue…) as a segmented switch kept in the URL. */
export default function LensTabs({ lenses, current }) {
  if (lenses.length < 2) return null;
  return (
    <Segmented
      label="Dashboard view"
      className="mb-4"
      items={lenses.map((l) => ({
        href: `/admin?view=${encodeURIComponent(l.id)}`,
        label: l.label,
        active: l.id === current,
      }))}
    />
  );
}
