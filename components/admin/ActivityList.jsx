"use client";
import Link from "@/components/ui/Link";
import { useState } from "react";
import { Modal } from "@/components/ui/overlay";

const words = (k) =>
  k
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_.]/g, " ")
    .replace(/^./, (c) => c.toUpperCase());
const show = (v) =>
  v === null || v === undefined || v === ""
    ? null
    : typeof v === "boolean"
      ? v
        ? "Yes"
        : "No"
      : Array.isArray(v)
        ? v.join(", ")
        : typeof v === "object"
          ? JSON.stringify(v)
          : String(v);
const when = (ms) =>
  ms
    ? new Date(ms).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Lagos",
      })
    : "";

/** Activity log as slim cards; tap one for the full entry. rows: [{ id, text, at, actor, action, ref, detail, href }] */
export default function ActivityList({ rows, empty = "No activity yet." }) {
  const [open, setOpen] = useState(null);
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <>
      <ul className="grid gap-1.5">
        {rows.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => setOpen(r)}
              className="flex w-full items-baseline justify-between gap-3 rounded-row bg-card px-3 py-2 text-left text-sm leading-snug shadow-sm transition-colors hover:bg-tint"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">{r.text}</span>
              <span className="shrink-0 text-[11px] tabular-nums text-muted">{when(r.at)}</span>
            </button>
          </li>
        ))}
      </ul>
      <Modal open={!!open} onClose={() => setOpen(null)} title="Activity" size="sm">
        {open && (
          <div className="space-y-4">
            <p className="text-base">{open.text}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted">Who</dt>
              <dd className="[overflow-wrap:anywhere]">{open.actor}</dd>
              <dt className="text-muted">When</dt>
              <dd>
                {open.at
                  ? new Date(open.at).toLocaleString("en-GB", {
                      dateStyle: "full",
                      timeStyle: "medium",
                      timeZone: "Africa/Lagos",
                    })
                  : "Unknown"}
              </dd>
              <dt className="text-muted">Action</dt>
              <dd>{words(open.action || "")}</dd>
              {(open.ref?.ref || open.ref?.label) && (
                <>
                  <dt className="text-muted">Record</dt>
                  <dd className="[overflow-wrap:anywhere]">
                    {open.href ? (
                      <Link href={open.href} className="text-link">
                        {open.ref.ref || open.ref.label}
                      </Link>
                    ) : (
                      open.ref.ref || open.ref.label
                    )}
                  </dd>
                </>
              )}
              {Object.entries(open.detail || {})
                .map(([k, v]) => [k, show(v)])
                .filter(([, v]) => v)
                .map(([k, v]) => [
                  <dt key={k + "t"} className="text-muted">
                    {words(k)}
                  </dt>,
                  <dd key={k + "d"} className="[overflow-wrap:anywhere]">
                    {v}
                  </dd>,
                ])}
            </dl>
          </div>
        )}
      </Modal>
    </>
  );
}
