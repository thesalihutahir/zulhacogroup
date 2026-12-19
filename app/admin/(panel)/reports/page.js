import Link from "next/link";
import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { Badge } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports" };
export default async function Reports() {
  const staff = await requireStaff("reports:view_division");
  if (!moduleOn(await getSettings(), "reports")) redirect("/admin");
  const vis = visibleDivisions(staff, "reports:view_division");
  const mine = divisions.filter((d) => !vis || vis.includes(d.slug)),
    months = lastMonths(6);
  const docs = (await db().collection("reports").limit(200).get()).docs.map(snap),
    by = Object.fromEntries(docs.map((r) => [`${r.division}-${r.month}`, r]));
  const tone = { draft: "neutral", submitted: "warning", reviewed: "success" };
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Monthly reports</h1>
        <p className="text-muted">Each division head submits a report with comments; the Group reviews it.</p>
      </div>
      <div className="space-y-6">
        {mine.map((d) => (
          <section key={d.slug} data-world={d.slug}>
            <h2 className="mb-3 !text-[1.0625rem] !font-semibold">{d.name}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {months.map((m) => {
                const r = by[`${d.slug}-${m}`];
                return (
                  <li key={m}>
                    <Link
                      href={`/admin/reports/${d.slug}/${m}`}
                      className="flex items-center justify-between gap-3 rounded-row bg-card p-4 no-underline shadow-sm transition hover:shadow-md"
                    >
                      <span>{monthLabel(m)}</span>
                      <Badge tone={tone[r?.status] || "neutral"} dot>
                        {r?.status === "reviewed"
                          ? "Reviewed"
                          : r?.status === "submitted"
                            ? "Submitted"
                            : r
                              ? "Draft"
                              : "Not started"}
                      </Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
