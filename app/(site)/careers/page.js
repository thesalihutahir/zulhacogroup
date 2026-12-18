import Link from "next/link";
import { getJobs, divisions } from "@/lib/content";
import { Block, SectionHeading } from "@/components/site/parts";
import { Badge, Button, EmptyState, Icon } from "@/components/ui/core";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = {
  title: "Careers",
  description: "Join Zulhaco Group. Open positions and general applications.",
};
export default async function Careers() {
  const jobs = await getJobs();
  const dn = (s) => divisions.find((d) => d.slug === s)?.name || "Zulhaco Group";
  return (
    <Block>
      <SectionHeading
        as="h1"
        kicker="Careers"
        title="Work with us."
        lead="We are building a values-led Nigerian group. See where you could fit."
      />
      {jobs.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {jobs.map((j, i) => (
            <li key={j.id}>
              <Link
                href={`/careers/${j.slug}`}
                data-world={j.division === "group" ? undefined : j.division}
                className={`group reveal reveal-d${(i % 2) + 1} flex h-full flex-col gap-3 rounded-3xl bg-card p-6 no-underline shadow-sm ring-1 ring-line transition hover:-translate-y-1 hover:shadow-md`}
              >
                <span className="block h-1 w-10 rounded-full bg-primary" />
                <h2 className="!text-2xl">{j.title}</h2>
                <p className="text-sm text-muted">
                  {dn(j.division)}
                  {j.location ? ` · ${j.location}` : ""}
                </p>
                {j.summary && <p className="text-muted">{j.summary}</p>}
                <div className="mt-auto flex items-center justify-between pt-2">
                  <Badge>{j.type}</Badge>
                  <span className="inline-flex items-center gap-2 text-link">
                    View role <Icon name="arrow" size={16} className="transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="briefcase" title="No open positions right now">
          You can still introduce yourself. We keep general applications on file.
        </EmptyState>
      )}
      <div className="reveal mt-10 flex flex-col items-start justify-between gap-4 rounded-3xl bg-panel/60 p-6 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-xl">Don’t see your role?</h3>
          <p className="text-muted">Send a general application.</p>
        </div>
        <Button href="/careers/general" variant="outline">
          Apply generally
        </Button>
      </div>
    </Block>
  );
}
