import Link from "next/link";
import { notFound } from "next/navigation";
import { getPost } from "@/lib/content";
import { Block } from "@/components/site/parts";
import { Icon } from "@/components/ui/core";
import { fmtDate } from "@/lib/format";
import Facts from "@/components/site/Facts";
import { groupMeta, postFacts } from "@/lib/seo";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export async function generateStaticParams() {
  return [];
}
export async function generateMetadata({ params }) {
  const p = await getPost((await params).slug);
  return p
    ? groupMeta(`/insights/${p.slug}`, {
        title: `${p.title} | Zulhaco Group`,
        description: p.excerpt || p.body,
        article: { date: p.date },
      })
    : {};
}
export default async function Post({ params }) {
  const p = await getPost((await params).slug);
  if (!p) notFound();
  return (
    <Block>
      <Facts of={postFacts(p)} />
      <article className="mx-auto max-w-2xl">
        <Link href="/insights" className="mb-6 inline-flex items-center gap-1 text-sm text-link no-underline">
          <Icon name="left" size={16} />
          All updates
        </Link>
        <p className="mb-1 text-sm text-muted">{fmtDate(p.date).split(",")[0]}</p>
        <h1 className="mb-8 !text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          {p.title}
        </h1>
        {p.images?.[0] && <img src={p.images[0]} alt="" className="mb-8 w-full rounded-card" />}
        <div className="space-y-5 text-lg leading-relaxed">
          {(p.body || "").split(/\n\n+/).map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
      </article>
    </Block>
  );
}
