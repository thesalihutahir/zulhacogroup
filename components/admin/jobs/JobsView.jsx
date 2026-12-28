"use client";
import Link from "@/components/ui/Link";
import { useMemo, useState } from "react";
import { usePathname } from "@/lib/navigation";
import { naira } from "@/lib/format";
import { Button, EmptyState, Badge } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { SearchInput, Select } from "@/components/ui/forms";
import { Items, JobItem } from "@/components/ui/rows";
import { filterJobs, jobChips } from "@/lib/core/jobs-list.js";
import { readCode } from "@/lib/core/counter.js";

// Chips run to the edge of a phone screen.
const EDGE = "-mx-4 !max-w-[100vw] px-4 sm:mx-0 sm:!max-w-full sm:px-0";
const Price = ({ r }) => (r.total === null ? "No price yet" : naira(r.total));
const Due = ({ r }) =>
  r.dueLabel ? (
    <span className={r.late ? "font-medium text-danger-fg" : ""}>{r.late ? `Late, ${r.dueLabel}` : r.dueLabel}</span>
  ) : null;

/**
 * Every job in one list, filtered by step. Rows on phones, a table when there is room to compare. `paying`: the jobs
 * with something left to pay, whatever their step; choosing one opens its payment sheet.
 */
export default function JobsView({ rows, divisions, initial = {}, canCreate, canHandOver, paying = false }) {
  const path = usePathname();
  const [q, setQ] = useState(initial.q || ""),
    [step, setStep] = useState(initial.step || ""),
    [division, setDivision] = useState(initial.division || "");
  const used = useMemo(() => new Set(rows.map((r) => r.division)), [rows]);
  const inDivision = useMemo(() => filterDivision(rows, division), [rows, division]);
  const shown = useMemo(() => {
    const found = filterJobs(rows, { q, step, division });
    if (!paying || q) return found;
    return rows.filter((r) => !division || r.division === division);
  }, [rows, q, step, division, paying]);
  const href = (r) => `/admin/jobs/${r.id}${paying ? "?pay=1" : ""}`;
  // The step stays in the address, so going back from a job returns to the same list.
  const pick = (id) => {
    setStep(id);
    const p = new URLSearchParams(window.location.search);
    if (id) p.set("step", id);
    else p.delete("step");
    window.history.replaceState(null, "", `${window.location.pathname}${p.size ? `?${p}` : ""}`);
  };
  const code = canHandOver && /\d/.test(q) ? readCode(q) : null;
  const empty = (
    <EmptyState
      icon="briefcase"
      title={rows.length ? "No jobs here" : paying ? "Nobody owes anything" : "No jobs yet"}
      action={
        !rows.length && canCreate && !paying ? (
          <Button href="/admin/jobs/new" icon="plus">
            New job
          </Button>
        ) : null
      }
    >
      {q
        ? "Try the customer’s name, phone number or job number."
        : rows.length
          ? "Jobs show here when they reach this step."
          : paying
            ? "Jobs with something left to pay show here."
            : "Walk-in jobs and online requests will show here."}
    </EmptyState>
  );
  return (
    <div className="space-y-3.5">
      {/* On computers the search in the page's top line does this, so the box shows only when it is already in use. */}
      <SearchInput
        value={q}
        onChange={setQ}
        placeholder="Name, phone, job or code"
        className={`search-pill ${paying || initial.q ? "lg:max-w-md" : "lg:hidden"}`}
      />
      <div className="lg:flex lg:items-center lg:gap-3">
        {!paying && <Tabs tabs={jobChips(inDivision)} value={step} onChange={pick} className={EDGE} />}
        {used.size > 1 && (
          <div className="hidden w-52 shrink-0 lg:ml-auto lg:block">
            <Select
              value={division}
              onChange={setDivision}
              ariaLabel="Division"
              options={[
                { value: "", label: "All divisions" },
                ...divisions.filter((d) => used.has(d.slug)).map((d) => ({ value: d.slug, label: d.name })),
              ]}
            />
          </div>
        )}
      </div>
      {code && (
        <Button href={`/admin/scan?code=${encodeURIComponent(q)}`} variant="soft" icon="qr" size="sm">
          Hand over the job with this code
        </Button>
      )}
      {!shown.length ? (
        empty
      ) : (
        <>
          <Items label="Jobs" className="lg:hidden">
            {shown.map((r) => (
              <JobItem key={r.id} r={r} href={href(r)} owed={paying} />
            ))}
          </Items>
          <div className="hidden overflow-x-auto rounded-card bg-card px-3 pb-2 shadow-sm lg:block">
            <table className="jobs-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Job</th>
                  <th>Due</th>
                  <th>Step</th>
                  <th className="!text-right">Total</th>
                  <th className="!text-right">Still owed</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={href(r)} className="job-link font-semibold text-fg no-underline">
                        {r.name}
                      </Link>
                    </td>
                    <td>{r.what || "–"}</td>
                    <td className="whitespace-nowrap">{r.dueLabel ? <Due r={r} /> : "–"}</td>
                    <td>
                      <Badge tone={r.tone} dot>
                        {r.stepLabel}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap text-right tabular-nums">
                      <Price r={r} />
                    </td>
                    <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                      {r.owed === null ? "–" : r.owed > 0 ? naira(r.owed) : "Paid"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
const filterDivision = (rows, d) => (d ? rows.filter((r) => r.division === d) : rows);
