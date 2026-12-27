"use client";
import { useState } from "react";
import { naira } from "@/lib/format";
import { Choice } from "@/components/admin/jobs/parts";
import { Item, Items, JobItem } from "@/components/ui/rows";

const none = (icon, title) => <Item icon={icon} title={title} />;

/** A customer's jobs, payments and files. */
export default function CustomerJobs({ jobs, payments, files, seesMoney }) {
  const [tab, setTab] = useState("jobs");
  return (
    <div className="space-y-3.5">
      <Choice
        label="Show"
        value={tab}
        onChange={setTab}
        card
        options={[
          { value: "jobs", label: "Jobs" },
          ...(seesMoney ? [{ value: "payments", label: "Payments" }] : []),
          { value: "files", label: "Files" },
        ]}
      />
      {tab === "jobs" && (
        <Items label="Jobs">
          {jobs.length ? jobs.map((r) => <JobItem key={r.id} r={r} who={false} />) : none("briefcase", "No jobs yet")}
        </Items>
      )}
      {tab === "payments" && (
        <Items label="Payments">
          {payments.length
            ? payments.map((p) => (
                <Item key={p.id} icon="arrow-in" title={p.title} sub={p.sub} value={`+${naira(p.amount)}`} />
              ))
            : none("wallet", "No payments yet")}
        </Items>
      )}
      {tab === "files" && (
        <Items label="Files">
          {files.length
            ? files.map((f) => (
                <Item
                  key={f.id}
                  file={f.clean ? `/api/files/${f.id}` : null}
                  icon={f.kind === "proof" ? "image" : "file"}
                  title={f.name}
                  sub={f.clean ? "Checked, safe to open" : f.status === "pending" ? "Still being checked" : "Blocked"}
                />
              ))
            : none("file", "No files yet")}
        </Items>
      )}
    </div>
  );
}
