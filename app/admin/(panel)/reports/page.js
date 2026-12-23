import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadReports } from "@/lib/reports-page";
import { Badge } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports" };
export default async function Reports() {
  const sections = await loadReports(await requireStaff("reports:view_division"));
  if (!sections) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Monthly reports
        </h1>
        <p className="text-muted">Each division head submits a report with comments; the Group reviews it.</p>
      </div>
      <div className="space-y-6">
        {sections.map((d) => (
          <section key={d.slug} data-world={d.slug}>
            <h2 className="mb-3 !text-[1rem] !font-semibold">{d.name}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {d.months.map((m) => (
                <li key={m.month}>
                  <Link
                    href={`/admin/reports/${d.slug}/${m.month}`}
                    className="flex items-center justify-between gap-3 rounded-row bg-card p-4 no-underline shadow-sm transition hover:shadow-md"
                  >
                    <span>{m.label}</span>
                    <Badge tone={m.tone} dot>
                      {m.status}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
