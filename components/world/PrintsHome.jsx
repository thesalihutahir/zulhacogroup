import Link from "next/link";
import { Button, Icon } from "@/components/ui/core";
import WorldImage from "@/components/ui/WorldImage";
import { Pill } from "@/components/site/parts";
import { FORM_FIELDS } from "@/lib/forms";
import { WorldBar, svcImg, WorldPortfolio, WorldCTA } from "./shared";

const STEPS = ["Tell us what you need", "Receive a written quote", "Approve your proof", "We print and finish", "Delivery or collection"];
const WHY = ["Print quality", "Consistency", "Clear communication", "Dependable turnaround"];

export default function PrintsHome({ d, services, work }) {
  const products = FORM_FIELDS.prints[0].options.filter((o) => o !== "Other");
  return (
    <>
      <WorldBar d={d} links={[["#services", "Services"], ["#products", "Products"], ["#process", "Process"], ["#work", "Work"]]} />
      <section className="section !pb-10"><div className="wrap grid items-center gap-10 md:grid-cols-2 lg:gap-16">
        <div>
          <p className="hero-in hero-in-1 kicker">Branding · Design · Print</p>
          <h1 className="hero-in hero-in-2 mb-4 !text-[clamp(2.4rem,8vw,4.6rem)]">{d.tagline}</h1>
          <p className="hero-in hero-in-3 mb-8 max-w-md text-lg text-muted">{d.summary}</p>
          <div className="hero-in hero-in-4 flex flex-col gap-3 sm:flex-row"><Button href="/request-quote?division=prints" size="lg" icon="arrow" className="!rounded-[var(--r-btn)]">Request a Quote</Button><Button href="#services" size="lg" variant="outline" className="!rounded-[var(--r-btn)]">See services</Button></div>
        </div>
        <div className="hero-in hero-in-3"><div className="crop-marks"><WorldImage name="prints-hero" alt="" ratio="aspect-[5/4]" className="r-card" priority /></div>
          <div className="mt-5 grid grid-cols-4 overflow-hidden r-card" aria-hidden="true">{["bg-deep", "bg-primary", "bg-accent", "bg-soft"].map((c) => <span key={c} className={`h-3 ${c}`} />)}</div></div>
      </div></section>

      <section id="products" className="section !pt-6"><div className="wrap">
        <div className="reveal mb-6"><p className="kicker">Start here</p><h2>What do you need printed?</h2></div>
        <div className="flex flex-wrap gap-2">{products.map((p) => (<Link key={p} href={`/request-quote?division=prints&product=${encodeURIComponent(p)}`} className="reveal inline-flex min-h-[46px] items-center gap-2 r-btn border border-line bg-card px-4 no-underline transition hover:border-primary hover:bg-tint">{p}<Icon name="arrow" size={14} className="text-link" /></Link>))}</div>
      </div></section>

      <section id="services" className="section"><div className="wrap">
        <div className="reveal mb-10 max-w-2xl"><p className="kicker">Services</p><h2>Everything from the first logo to the final finish.</h2></div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s, i) => (
            <Link key={s.id} href={`/services/${s.slug}`} className={`group reveal reveal-d${(i % 3) + 1} flex flex-col overflow-hidden r-card bg-card no-underline shadow-sm ring-1 ring-line transition duration-200 hover:shadow-md hover:ring-primary`}>
              <div className="aspect-[16/10] overflow-hidden">{svcImg(s, d, i)}</div>
              <div className="flex flex-1 flex-col gap-3 p-5"><p className="kicker !mb-0">{String(i + 1).padStart(2, "0")}</p><h3 className="text-xl">{s.title}</h3>{s.summary && <p className="text-sm text-muted">{s.summary}</p>}
                <div className="mt-auto flex flex-wrap gap-1.5 pt-2">{["Size", "Material", "Finish", "Quantity"].map((x) => <Pill key={x}>{x}</Pill>)}</div>
                <span className="inline-flex items-center gap-2 text-sm text-link">Request a quote <Icon name="arrow" size={15} className="transition-transform duration-200 group-hover:translate-x-1" /></span></div>
            </Link>))}
        </div>
      </div></section>

      <section id="process" className="band"><div className="wrap section">
        <div className="reveal mb-10"><p className="kicker !text-on-band/70">Process</p><h2>Clear steps, no surprises.</h2></div>
        <ol className="grid gap-6 md:grid-cols-5">{STEPS.map((s, i) => (<li key={s} className={`reveal reveal-d${Math.min(i + 1, 4)}`}><div className="mb-3 hidden h-px bg-on-band/25 md:block"><div className="line-draw h-px bg-on-band" /></div><span className="mb-2 inline-grid h-9 w-9 place-items-center r-btn bg-on-band text-band">{i + 1}</span><p className="text-lg">{s}</p></li>))}</ol>
      </div></section>

      <section className="section"><div className="wrap grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{WHY.map((w, i) => (<div key={w} className={`reveal reveal-d${i + 1} flex items-center gap-3 r-card bg-tint p-5`}><Icon name="check" className="text-link" />{w}</div>))}</div></section>
      <WorldPortfolio d={d} work={work} />
      <WorldCTA d={d} title="Ready when you are." text="Tell us about your job and receive a written quotation, with your proof approved before we print." />
    </>
  );
}
