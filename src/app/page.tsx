import Link from "next/link";
import site from "@/lib/site.json";

export default function Home() {
  const prints = site.divisions[0];
  return (
    <>
      <section className="hero"><div className="wrap">
        <p className="label">Zulhaco Group · Kaduna, Nigeria</p>
        <h1>{site.company.tagline}</h1>
        <p className="lead">Printing, multimedia, apparel and community support under one ethical standard.</p>
        <div className="actions"><Link href="/#contact" className="btn btn-cta">Request a Quote</Link><Link href="/#divisions" className="btn">Explore our divisions</Link></div>
      </div></section>

      <section id="divisions"><div className="wrap">
        <p className="label">Our divisions</p><h2>Four divisions, one standard.</h2>
        <div className="grid c4">
          {site.divisions.map((d) => (
            <Link key={d.slug} href={`/divisions/${d.slug}`} className="card" data-division={d.slug}>
              <h3>{d.name}</h3><p>{d.summary}</p><span className="go">View division →</span>
            </Link>
          ))}
        </div>
      </div></section>

      <section data-division="prints"><div className="wrap">
        <p className="label">Zulhaco Prints</p><h2>{prints.tagline}</h2>
        <ul className="list">{prints.services.map((s) => <li key={s}>{s}</li>)}</ul>
        <div className="actions"><Link href="/divisions/prints" className="btn">See Prints services</Link></div>
      </div></section>

      <section><div className="wrap">
        <p className="label">How it works</p><h2>From request to delivery.</h2>
        <ol className="steps">{site.steps.map((s) => <li key={s.t}><h3>{s.t}</h3><p className="muted">{s.d}</p></li>)}</ol>
      </div></section>

      <section className="band" id="about"><div className="wrap">
        <p className="label">About</p><h2>Business grounded in Islamic principles.</h2>
        <p className="muted" style={{ maxWidth: "60ch" }}>Honesty, fairness, transparent pricing and fulfilment of commitments guide how we deal with customers, staff, suppliers and partners. {site.company.legal} was incorporated on {site.company.incorporated} ({site.company.rc}).</p>
      </div></section>
    </>
  );
}
