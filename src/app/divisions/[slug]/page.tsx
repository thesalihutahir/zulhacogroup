import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import site from "@/lib/site.json";

export function generateStaticParams() { return site.divisions.map((d) => ({ slug: d.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const d = site.divisions.find((x) => x.slug === slug);
  return d ? { title: d.name, description: d.summary } : {};
}

export default async function Division({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = site.divisions.find((x) => x.slug === slug);
  if (!d) notFound();
  return (
    <div data-division={d.slug}>
      <section className="hero"><div className="wrap">
        <img src={`/brand/logo-${d.slug}.svg`} alt={d.name} style={{ height: 96, width: "auto", marginBottom: 24 }} />
        <h1>{d.name}</h1>
        {d.tagline && <p className="lead">{d.tagline}</p>}
        <p>{d.summary}</p>
        <div className="actions"><Link href="/#contact" className="btn btn-cta">Request a Quote</Link><Link href="/" className="btn">Back to home</Link></div>
      </div></section>
      <section><div className="wrap">
        <p className="label">Services</p>
        <ul className="list">{d.services.map((s) => <li key={s}>{s}</li>)}</ul>
        {d.slug === "aid" && <p className="muted" style={{ marginTop: 24 }}>Zulhaco Aid is a division of {site.company.legal}.</p>}
      </div></section>
    </div>
  );
}
