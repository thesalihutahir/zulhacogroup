"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { naira } from "@/lib/format";
import { Button, EmptyState, Badge } from "@/components/ui/core";
import { IconCircle } from "@/components/ui/app";
import { Tabs } from "@/components/ui/nav";
import { SearchInput, Select } from "@/components/ui/forms";
import { filterJobs, jobChips } from "@/lib/core/jobs-list.js";
import { readCode } from "@/lib/core/counter.js";

const Price = ({ r }) => (r.total === null ? "No price yet" : naira(r.total));
const Due = ({ r }) =>
  r.dueLabel ? (
    <span className={r.late ? "font-medium text-danger-fg" : ""}>{r.late ? `Late, ${r.dueLabel}` : r.dueLabel}</span>
  ) : null;

/** Every job in one list, filtered by step. Rows on phones, a table when there is room to compare. */
export default function JobsView({ rows, divisions, initial = {}, canCreate, canHandOver }) {
  const path = usePathname();
  const [q, setQ] = useState(initial.q || ""),
    [step, setStep] = useState(initial.step || ""),
    [division, setDivision] = useState(initial.division || "");
  const used = useMemo(() => new Set(rows.map((r) => r.division)), [rows]);
  const inDivision = useMemo(() => filterDivision(rows, division), [rows, division]);
  const shown = useMemo(() => filterJobs(rows, { q, step, division }), [rows, q, step, division]);
  // The step stays in the address, so going back from a job returns to the same list.
  const pick = (id) => {
    setStep(id);
    const p = new URLSearchParams(window.location.search);
    if (id) p.set("step", id);
    else p.delete("step");
    window.history.replaceState(null, "", `${path}${p.size ? `?${p}` : ""}`);
  };
  const code = canHandOver && /\d/.test(q) ? readCode(q) : null;
  const empty = (
    <EmptyState
      icon="briefcase"
      title={rows.length ? "No jobs here" : "No jobs yet"}
      action={
        !rows.length && canCreate ? (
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
          : "Walk-in jobs and online requests will show here."}
    </EmptyState>
  );
  return (
    <div className="space-y-4">
      <div className="flex gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Name, phone, job or code" className="search-pill flex-1" />
        {used.size > 1 && (
          <div className="w-40 sm:w-52">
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
      <Tabs tabs={jobChips(inDivision)} value={step} onChange={pick} />
      {code && (
        <Button href={`/admin/scan?code=${encodeURIComponent(q)}`} variant="soft" icon="qr" size="sm">
          Hand over the job with this code
        </Button>
      )}
      {!shown.length ? (
        empty
      ) : (
        <>
          <ul className="divide-y divide-line rounded-card bg-card px-2 shadow-sm lg:hidden">
            {shown.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/admin/jobs/${r.id}`}
                  className="flex min-h-[72px] items-center gap-3 rounded-row px-2 py-3 text-fg no-underline active:bg-tint"
                >
                  <IconCircle icon={r.icon} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold tracking-[-0.01em]">{r.name}</span>
                    <span className="line-clamp-2 block text-sm text-muted">
                      {r.what}
                      {r.dueLabel && r.step !== "done" && r.step !== "stopped" ? (
                        <>
                          {r.what ? ", " : ""}
                          {r.late ? <Due r={r} /> : `due ${r.dueLabel}`}
                        </>
                      ) : null}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold tabular-nums">
                      <Price r={r} />
                    </span>
                    <Badge tone={r.tone} dot className="mt-1">
                      {r.stepLabel}
                    </Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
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
                      <Link href={`/admin/jobs/${r.id}`} className="job-link font-semibold text-fg no-underline">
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
