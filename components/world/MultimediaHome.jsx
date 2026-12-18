import Link from "next/link";
import { Button, Icon } from "@/components/ui/core";
import WorldImage from "@/components/ui/WorldImage";
import FilmStrip from "@/components/site/FilmStrip";
import { svcImg, WorldPortfolio, WorldCTA } from "./shared";

const STEPS = ["Share your brief", "Receive a written quote", "Plan and shoot", "Edit and review", "Final delivery"];

export default function MultimediaHome({ d, services, work }) {
  return (
    <>
      <section className="relative isolate flex min-h-[92svh] items-end overflow-hidden bg-deep text-white">
        <WorldImage name="mm-hero" alt="" ratio="absolute inset-0 -z-20 h-full" priority mobile />
        <div
          className="absolute inset-0 -z-10 bg-gradient-to-t from-deep via-deep/50 to-transparent"
          aria-hidden="true"
        />
        <div className="wrap w-full pb-14 pt-32 sm:pb-20">
          <p className="hero-in hero-in-1 mb-4 text-[13px] uppercase tracking-[0.28em] text-white/75">
            Photography · Film · Design
          </p>
          <h1 className="hero-in hero-in-2 !text-[clamp(2.8rem,11vw,7.5rem)] !leading-[0.98]">
            Zulhaco
            <br />
            Multimedia
          </h1>
          <p className="hero-in hero-in-3 mt-6 max-w-lg text-lg text-white/85">{d.summary}</p>
          <div className="hero-in hero-in-4 mt-8 flex flex-col gap-3 sm:flex-row">
            <Button
              href="/request-quote?division=multimedia"
              size="lg"
              icon="arrow"
              className="!border-[rgb(var(--c-accent))] !bg-[rgb(var(--c-accent))] !text-deep !rounded-[var(--r-btn)]"
            >
              Start a project
            </Button>
            <Button
              href="#services"
              size="lg"
              variant="outline"
              className="!border-white/70 !text-white hover:!bg-white hover:!text-deep !rounded-[var(--r-btn)]"
            >
              What we make
            </Button>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <p className="reveal max-w-4xl !text-[clamp(1.6rem,4.2vw,3rem)] !leading-[1.2] text-fg">
            Stories told with care: for brands, events and the people behind them.
          </p>
        </div>
      </section>

      <section id="services" className="section !pt-4">
        <div className="wrap">
          <div className="reveal mb-8 flex items-end justify-between gap-4">
            <div>
              <h2>What we make.</h2>
            </div>
          </div>
          <FilmStrip>
            {services.map((s, i) => (
              <Link
                key={s.id}
                href={`/services/${s.slug}`}
                className="group relative block w-[78vw] max-w-[360px] shrink-0 snap-start overflow-hidden r-card no-underline sm:w-[340px]"
              >
                <div className="aspect-[4/5] overflow-hidden bg-panel">{svcImg(s, d, i)}</div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                  <p className="mb-1 text-sm text-white/70">{String(i + 1).padStart(2, "0")}</p>
                  <h3 className="text-xl">{s.title}</h3>
                  <span className="mt-2 inline-flex items-center gap-2 text-sm opacity-90">
                    Enquire{" "}
                    <Icon
                      name="arrow"
                      size={15}
                      className="transition-transform duration-500 group-hover:translate-x-1"
                    />
                  </span>
                </div>
              </Link>
            ))}
          </FilmStrip>
        </div>
      </section>

      <section id="process" className="section">
        <div className="wrap grid gap-10 md:grid-cols-[1fr_1.4fr]">
          <div className="reveal">
            <h2>Calm, planned, delivered.</h2>
          </div>
          <ol className="divide-y divide-line">
            {STEPS.map((s, i) => (
              <li key={s} className={`reveal reveal-d${Math.min(i + 1, 4)} flex items-baseline gap-6 py-5`}>
                <span className="w-12 text-3xl text-muted/60">{String(i + 1).padStart(2, "0")}</span>
                <span className="text-xl">{s}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <WorldPortfolio d={d} work={work} />
      <WorldCTA
        d={d}
        title="Have a story to tell?"
        text="Share your brief and we will reply with a written quotation covering scope, revisions and delivery."
        label="Start a project"
      />
    </>
  );
}
