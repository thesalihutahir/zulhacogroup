import Link from "next/link";
import { Button, Icon } from "@/components/ui/core";
import WorldImage from "@/components/ui/WorldImage";
import { svcImg, WorldPortfolio, WorldCTA } from "./shared";

const STEPS = [
  "Tell us your needs",
  "Receive a written quote",
  "Confirm sizes and sample",
  "Production",
  "Delivery or collection",
];
const FIT = [
  ["users", "Send a size list", "Organisations can send names and sizes in one go."],
  ["edit", "Arrange measurements", "Prefer a fitting? Tell us and we will arrange it."],
  ["check", "Confirm a sample", "For uniform orders, a sample is approved before production."],
];

export default function ApparelHome({ d, services, work }) {
  return (
    <>
      <section className="section">
        <div className="wrap grid items-end gap-10 md:grid-cols-[1fr_1.1fr] lg:gap-20">
          <div className="hero-in hero-in-3 order-2 md:order-1">
            <WorldImage
              name="ap-hero"
              alt=""
              ratio="aspect-[4/5]"
              className="r-card"
              priority
              mobile
              sizes="(min-width: 768px) 50vw, 100vw"
            />
          </div>
          <div className="order-1 pb-4 md:order-2">
            <h1 className="hero-in hero-in-2 mb-5 !text-[clamp(2.4rem,7vw,4.4rem)] !font-light">
              Zulhaco
              <br />
              Apparel
            </h1>
            <div className="hero-in hero-in-2 mb-6 h-px w-24 bg-accent" />
            <p className="hero-in hero-in-3 mb-8 max-w-md text-lg text-muted">{d.summary}</p>
            <div className="hero-in hero-in-4 flex flex-col gap-3 sm:flex-row">
              <Button href="/request-quote?division=apparel" size="lg" icon="arrow" className="!rounded-[var(--r-btn)]">
                Request a Quote
              </Button>
              <Button href="#collection" size="lg" variant="outline" className="!rounded-[var(--r-btn)]">
                View the collection
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line">
        <div className="wrap flex flex-wrap justify-between gap-x-8 gap-y-2 py-5 text-sm uppercase tracking-[0.18em] text-muted">
          {["Made to measure", "Uniforms", "Branded merchandise", "Embroidery"].map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
      </section>

      <section id="collection" className="section">
        <div className="wrap">
          <div className="reveal mb-10">
            <h2 className="!font-light">What we make.</h2>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-3">
            {services.map((s, i) => (
              <Link
                key={s.id}
                href={`/services/${s.slug}`}
                className={`group reveal reveal-d${(i % 3) + 1} block no-underline ${i % 3 === 1 ? "lg:mt-10" : ""}`}
              >
                <div className="relative aspect-[3/4] overflow-hidden r-card bg-panel ring-1 ring-line">
                  {svcImg(s, d, i)}
                  <span className="absolute inset-x-0 bottom-0 translate-y-full bg-primary py-3 text-center text-sm text-on-primary transition-transform duration-300 group-hover:translate-y-0">
                    Request →
                  </span>
                </div>
                <p className="mt-3 text-sm text-muted">{String(i + 1).padStart(2, "0")}</p>
                <h3 className="text-lg !font-light">{s.title}</h3>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="fit" className="section bg-panel/50">
        <div className="wrap">
          <div className="reveal mb-10 max-w-xl">
            <h2 className="!font-light">Sizing, made simple.</h2>
          </div>
          <div className="grid gap-8 md:grid-cols-3">
            {FIT.map(([icon, t, x], i) => (
              <div key={t} className={`reveal reveal-d${i + 1} border-t border-fg/40 pt-5`}>
                <Icon name={icon} className="mb-3 text-link" />
                <h3 className="mb-1.5 !font-light">{t}</h3>
                <p className="text-muted">{x}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="process" className="section">
        <div className="wrap">
          <div className="reveal mb-8">
            <h2 className="!font-light">From brief to wardrobe.</h2>
          </div>
          <ol className="grid gap-px overflow-hidden bg-line ring-1 ring-line md:grid-cols-5">
            {STEPS.map((s, i) => (
              <li key={s} className={`reveal reveal-d${Math.min(i + 1, 4)} bg-card p-5`}>
                <p className="mb-6 text-sm text-muted">{String(i + 1).padStart(2, "0")}</p>
                <p className="text-lg">{s}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <WorldPortfolio d={d} work={work} />
      <WorldCTA
        d={d}
        title="Dressed for the occasion."
        text="Tell us what you need. Individuals, schools and organisations are all welcome."
      />
    </>
  );
}
