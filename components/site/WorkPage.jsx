import Link from "next/link";
import { Button, Icon } from "@/components/ui/core";
import { WorkGrid } from "@/components/site/home";
import { Block, SectionHeading } from "@/components/site/parts";
import { Band, Heading } from "@/components/site/web";
import { requestLink } from "@/lib/core/quote-divisions.js";
import { askUrl, divisionUrl, mainUrl } from "@/lib/core/division-address.js";
import { moreWork, workFilters } from "@/lib/core/work.js";
import { pagePictures } from "@/lib/core/site-pictures.js";
import site from "@/lib/site.json";
import WorkBrowser from "./WorkBrowser";
import WorkPictures from "./WorkPictures";
import { WorkCards } from "./Work";

const nameOf = (division) => site.divisions.find((d) => d.slug === division)?.name || "Zulhaco Group";

/** Where a button about a division's work leads: the request form with the service chosen, or the contact page. */
function askAbout(settings, division, service) {
  if (division === "aid")
    return { href: askUrl("aid", requestLink(settings, "aid", { type: "Partnership" })), label: "Get involved" };
  if (division === "group") return { href: requestLink(settings).href, label: requestLink(settings).label };
  const ask = requestLink(settings, division, service ? { service } : {});
  return {
    href: askUrl(division, ask),
    label:
      service || ask.open ? (ask.open ? "Request something like this" : "Ask about something like this") : ask.label,
  };
}

/** "Our work": of one division, or of the whole group (`division` null). */
export function WorkIndex({ division = null, items, services = [], settings, start }) {
  const order = division
    ? services.map((s) => ({ id: s.slug, label: s.title }))
    : [
        ...site.divisions.map((d) => ({ id: d.slug, label: d.name.replace("Zulhaco ", "") })),
        { id: "group", label: "The Group" },
      ];
  const by = division ? "service" : "division";
  // Until work is published, the page shows the home page's own pictures of finished jobs.
  const pictures = items.length ? [] : pagePictures(division || "group", settings.pictures);
  const ask = division ? requestLink(settings, division) : requestLink(settings);
  return (
    <Block>
      <SectionHeading
        as="h1"
        title="Our work"
        lead={
          items.length
            ? division === "aid"
              ? "What we have done, with the people we worked with."
              : "Finished jobs. Open one to see its pictures and ask for something like it."
            : pictures.length
              ? "Some of the jobs we have finished."
              : "We will show our finished work here soon."
        }
      />
      {items.length > 0 ? (
        <WorkBrowser
          items={items}
          by={by}
          filters={workFilters(items, by, order)}
          start={start}
          showDivision={!division}
        />
      ) : pictures.length > 0 ? (
        <WorkGrid pictures={pictures} />
      ) : (
        <Button href={division ? askUrl(division, ask) : ask.href}>{ask.label}</Button>
      )}
    </Block>
  );
}

/** One piece of work: every picture, what it is, and a way to ask for the same. */
export function WorkProject({ w, all, settings }) {
  const group = w.division === "group",
    list = group ? mainUrl("/portfolio") : divisionUrl(w.division, "/portfolio"),
    ask = askAbout(settings, w.division, w.service),
    more = moreWork(all, w);
  const facts = [
    [
      "Kind of work",
      w.kind && (
        <Link href={divisionUrl(w.division, `/services/${w.service}`)} className="text-link underline">
          {w.kind}
        </Link>
      ),
    ],
    ["Made for", w.client],
    ["Finished", w.when],
  ].filter(([, x]) => x);
  return (
    <div data-world={group ? undefined : w.division} className="bg-page">
      <Block className="!pt-6 sm:!pt-8">
        <Link
          href={list}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-line px-4 text-sm font-semibold text-fg no-underline transition-colors hover:border-fg/40"
        >
          <Icon name="left" size={14} />
          Our work
        </Link>
        <div className="mt-5 grid gap-7 lg:mt-7 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-14">
          <WorkPictures title={w.title} images={w.images} />
          <div className="lg:sticky lg:top-28 lg:self-start">
            <h1 className="!text-[clamp(2rem,4vw,3rem)] !font-bold !leading-[1.05] !tracking-[-0.04em]">{w.title}</h1>
            {w.description && (
              <div className="mt-4 space-y-3 text-[17px] leading-relaxed text-muted">
                {w.description.split(/\n\s*\n/).map((p, i) => (
                  <p key={i} className="whitespace-pre-line">
                    {p}
                  </p>
                ))}
              </div>
            )}
            {facts.length > 0 && (
              <dl className="mt-6 border-t border-line">
                {facts.map(([t, x]) => (
                  <div key={t} className="flex justify-between gap-6 border-b border-line py-3.5 text-[16px]">
                    <dt className="shrink-0 text-muted">{t}</dt>
                    <dd className="min-w-0 text-right font-medium">{x}</dd>
                  </div>
                ))}
              </dl>
            )}
            <Button href={ask.href} size="lg" className="mt-7 max-sm:w-full">
              {ask.label}
            </Button>
          </div>
        </div>
      </Block>
      {more.length > 0 && (
        <Band tone="alt" id="more">
          <Heading title={`More from ${nameOf(w.division)}`} />
          <WorkCards items={more} className="mt-8 sm:mt-10" />
        </Band>
      )}
    </div>
  );
}
