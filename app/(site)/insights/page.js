import Link from "next/link";
import { getPosts } from "@/lib/content";
import { Block, SectionHeading } from "@/components/site/parts";
import { EmptyState, Icon } from "@/components/ui/core";
import { fmtDate } from "@/lib/format";
import { groupMeta } from "@/lib/seo";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const generateMetadata = async () =>
  groupMeta("/insights", {
    title: "News and Updates | Zulhaco Group",
    description: "News and updates from Zulhaco Group in Kaduna, Nigeria.",
    index: (await getPosts()).length > 0,
  });
export default async function Insights() {
  const posts = await getPosts();
  return (
    <Block>
      <SectionHeading as="h1" kicker="Insights" title="News and updates." />
      {posts.length ? (
        <div className="divide-y divide-line border-y border-line">
          {posts.map((p, i) => (
            <Link
              key={p.id}
              href={`/insights/${p.slug}`}
              className="group flex flex-col gap-2 py-6 text-fg no-underline"
            >
              <p className="text-sm text-muted">{fmtDate(p.date).split(",")[0]}</p>
              <h2 className="!text-[19px] !font-semibold group-hover:underline">{p.title}</h2>
              {p.excerpt && <p className="text-muted">{p.excerpt}</p>}
              <span className="mt-2 inline-flex items-center gap-2 text-link">Read</span>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState plain icon="file" title="No updates yet">
          We will share news here.
        </EmptyState>
      )}
    </Block>
  );
}
