import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { marketingGate } from "@/lib/marketing-nav";
import { seoIssues } from "@/lib/marketing";
import MarketingNav from "@/components/admin/marketing/MarketingNav";
import { Badge, EmptyState } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "SEO health" };
const LABEL = { services: "Service", posts: "Insight", portfolio: "Portfolio" };
export default async function Seo() {
  const staff = await requireStaff("marketing:seo");
  const tabs = await marketingGate(staff),
    issues = await seoIssues();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">SEO health</h1>
        <p className="text-muted">Published items that would look weak in search results or when shared.</p>
      </div>
      <MarketingNav tabs={tabs} />
      {issues.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {issues.map((i, n) => (
            <li key={n}>
              <Link
                href={`/admin/content/${i.type}/${i.id}`}
                className="flex items-start justify-between gap-3 rounded-row bg-card p-4 no-underline shadow-sm transition hover:shadow-md"
              >
                <span>
                  <span className="block">{i.title}</span>
                  <span className="text-sm text-muted">{i.issue}</span>
                </span>
                <Badge tone="warning">{LABEL[i.type]}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="check" title="No issues found">
          Published content has summaries, descriptions and images.
        </EmptyState>
      )}
    </div>
  );
}
