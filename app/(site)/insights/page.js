import Link from "next/link";
import { getPosts } from "@/lib/content";
import { Section, Kicker, Empty } from "@/components/ui";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Insights", description: "News and updates from Zulhaco Group." };
export default async function Insights() {
  const posts = await getPosts();
  return (
    <Section><Kicker>Insights</Kicker><h1 className="mb-8">News and updates.</h1>
      {posts.length ? <div className="grid gap-4 md:grid-cols-2">{posts.map((p) => <Link key={p.id} href={`/insights/${p.slug}`} className="card no-underline"><p className="kicker !mb-1">{fmtDate(p.date).split(",")[0]}</p><h2 className="!text-xl">{p.title}</h2>{p.excerpt && <p className="mt-2 text-slate">{p.excerpt}</p>}</Link>)}</div> : <Empty>No updates yet.</Empty>}
    </Section>
  );
}
