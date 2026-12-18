import Link from "next/link";
import { getPosts } from "@/lib/content";
import { Block, SectionHeading } from "@/components/site/parts";
import { EmptyState, Icon } from "@/components/ui/core";
import { fmtDate } from "@/lib/format";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = { title: "Insights", description: "News and updates from Zulhaco Group." };
export default async function Insights() {
  const posts = await getPosts();
  return (
    <Block>
      <SectionHeading as="h1" kicker="Insights" title="News and updates." />
      {posts.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {posts.map((p, i) => (
            <Link
              key={p.id}
              href={`/insights/${p.slug}`}
              className={`group reveal reveal-d${(i % 2) + 1} flex flex-col gap-2 rounded-3xl bg-card p-6 no-underline shadow-sm ring-1 ring-line transition hover:-translate-y-1 hover:shadow-md`}
            >
              <p className="kicker !mb-0">{fmtDate(p.date).split(",")[0]}</p>
              <h2 className="!text-2xl">{p.title}</h2>
              {p.excerpt && <p className="text-muted">{p.excerpt}</p>}
              <span className="mt-2 inline-flex items-center gap-2 text-link">
                Read <Icon name="arrow" size={16} className="transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState icon="file" title="No updates yet">
          We will share news here.
        </EmptyState>
      )}
    </Block>
  );
}
