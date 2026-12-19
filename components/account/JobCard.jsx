import Link from "next/link";
import { StatusPill, StepTracker } from "@/components/ui/app";
import { JOB_STEPS } from "@/lib/account-data";

const money = (n) => "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 });

/** One job (request, quote and order together) as a card with its stage tracker. */
export default function JobCard({ job }) {
  return (
    <li data-world={job.division} className="min-w-0">
      <div className="rounded-card bg-card p-5 shadow-sm">
        <Link href={`/account/jobs/${job.ref}`} className="block text-fg no-underline">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="line-clamp-2 font-semibold">{job.title}</p>
              <p className="text-sm text-muted">
                {job.ref} · {job.date}
              </p>
            </div>
            <StatusPill tone={job.tone}>{job.status}</StatusPill>
          </div>
          {!job.stopped && <StepTracker steps={JOB_STEPS} current={job.stage} className="mt-5" />}
        </Link>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
          <span className="text-muted">
            {job.total != null ? money(job.total) : "Awaiting quote"}
            {job.due ? ` · due ${job.due}` : ""}
          </span>
          <span className="flex gap-4">
            {job.state === "done" && (
              <Link href={`/request-quote?reorder=${job.ref}`} className="font-medium text-link no-underline">
                Order again
              </Link>
            )}
            <Link href={`/account/jobs/${job.ref}`} className="font-medium text-link no-underline">
              Open
            </Link>
          </span>
        </div>
      </div>
    </li>
  );
}
