import { requireCustomer } from "@/lib/session";
import { loadAccount } from "@/lib/account-data";
import JobCard from "@/components/account/JobCard";
import { PageHeader, FilterChips } from "@/components/ui/app";
import { Button, EmptyState } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "My jobs", robots: { index: false } };
const FILTERS = [
  ["active", "Active"],
  ["done", "Finished"],
  ["all", "All"],
];

/** Every request, quote and order as one list of jobs, filtered in the URL. */
export default async function Jobs({ searchParams }) {
  const me = await requireCustomer();
  const q = (await searchParams)?.f;
  const f = FILTERS.some(([k]) => k === q) ? q : "active";
  const { jobs } = await loadAccount(me);
  const count = { active: jobs.filter((j) => j.state === "open").length, all: jobs.length };
  count.done = count.all - count.active;
  const shown = f === "all" ? jobs : jobs.filter((j) => (f === "active" ? j.state === "open" : j.state === "done"));
  return (
    <div className="wrap max-w-3xl pb-10 pt-4">
      <PageHeader
        title="My jobs"
        sub="Requests, quotes and orders in one place."
        action={
          <Button href="/request-quote" icon="plus" size="sm">
            New
          </Button>
        }
      />
      <FilterChips
        className="mb-4"
        label="Show jobs"
        items={FILTERS.map(([k, l]) => ({
          href: k === "active" ? "/account/jobs" : `/account/jobs?f=${k}`,
          label: l,
          active: f === k,
          count: count[k],
        }))}
      />
      {shown.length ? (
        <ul className="grid gap-3">
          {shown.map((j) => (
            <JobCard key={j.id} job={j} />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon="box"
          title={f === "active" ? "No active jobs" : "Nothing here yet"}
          action={
            <Button href="/request-quote" icon="plus">
              Request a quote
            </Button>
          }
        >
          {f === "active" ? "When you send a request, you can follow it here." : "Finished jobs will appear here."}
        </EmptyState>
      )}
    </div>
  );
}
