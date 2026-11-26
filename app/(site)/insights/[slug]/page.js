import { notFound } from "next/navigation";
import { getPost } from "@/lib/content";
import { Section, Kicker } from "@/components/ui";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }) {
  const p = await getPost((await params).slug);
  return p ? { title: p.title, description: p.excerpt || undefined } : {};
}
export default async function Post({ params }) {
  const p = await getPost((await params).slug);
  if (!p) notFound();
  return (
    <Section><Kicker>{fmtDate(p.date).split(",")[0]}</Kicker><h1 className="mb-6">{p.title}</h1>
      {p.images?.[0] && <img src={p.images[0]} alt="" className="mb-6 w-full max-w-2xl rounded-xl2" />}
      <div className="max-w-2xl space-y-4">{(p.body || "").split(/\n\n+/).map((t, i) => <p key={i}>{t}</p>)}</div></Section>
  );
}
