import Link from "next/link";
import { notFound } from "next/navigation";
import { getJob, divisions } from "@/lib/content";
import ApplyForm from "@/components/site/ApplyForm";
import { Block } from "@/components/site/parts";
import { Badge, Icon } from "@/components/ui/core";
import { WorldMark } from "@/components/theme/WorldSync";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export async function generateStaticParams() {
  return [];
}
export async function generateMetadata({ params }) {
  const j = (await params).slug === "general" ? { title: "General application" } : await getJob((await params).slug);
  return j ? { title: j.title } : {};
}
export default async function Job({ params }) {
  const { slug } = await params;
  const job =
    slug === "general"
      ? {
          slug: "general",
          title: "General application",
          division: "group",
          type: "",
          summary:
            "Introduce yourself and tell us what you could bring to Zulhaco Group. We keep general applications on file.",
          description: "",
          requirements: "",
        }
      : await getJob(slug);
  if (!job) notFound();
  const dn = divisions.find((d) => d.slug === job.division)?.name || "Zulhaco Group";
  const paras = (t) => (t || "").split(/\n\n+/).filter(Boolean);
  return (
    <div data-world={job.division === "group" ? undefined : job.division}>
      <WorldMark world={job.division} />
      <Block>
        <Link href="/careers" className="mb-6 inline-flex items-center gap-1 text-sm text-link no-underline">
          <Icon name="left" size={16} />
          All positions
        </Link>
        <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="mb-1 text-sm text-muted">{dn}</p>
            <h1 className="mb-3 !text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
              {job.title}
            </h1>
            <div className="mb-6 flex flex-wrap gap-2">
              {job.type && <Badge>{job.type}</Badge>}
              {job.location && <Badge>{job.location}</Badge>}
              {job.closingDate && <Badge tone="warning">Closes {job.closingDate}</Badge>}
            </div>
            {job.summary && <p className="mb-6 text-lg text-muted">{job.summary}</p>}
            {paras(job.description).length > 0 && (
              <section className="mb-6">
                <h2 className="mb-2 !text-lg !font-semibold">About the role</h2>
                <div className="space-y-3 text-muted">
                  {paras(job.description).map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              </section>
            )}
            {paras(job.requirements).length > 0 && (
              <section>
                <h2 className="mb-2 !text-lg !font-semibold">What we are looking for</h2>
                <div className="space-y-3 text-muted">
                  {paras(job.requirements).map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              </section>
            )}
          </div>
          <div>
            <ApplyForm job={{ slug: job.slug, title: job.title }} />
          </div>
        </div>
      </Block>
    </div>
  );
}
