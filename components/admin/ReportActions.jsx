"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { Field, Textarea } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "./useAct";

export default function ReportActions({
  division,
  month,
  status,
  comment: c0,
  reviewComment: r0,
  canSubmit,
  canReview,
}) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const [comment, setComment] = useState(c0 || ""),
    [rc, setRc] = useState(r0 || "");
  const send = (action, msg) =>
    run(() => post("/api/admin/reports", { division, month, action, comment, reviewComment: rc }), msg);
  const editable = canSubmit && (!status || status === "draft");
  return (
    <div className="space-y-5 print:hidden">
      <div className="space-y-3 rounded-card bg-card p-5 shadow-sm">
        <h2 className="!text-[1.0625rem] !font-semibold">Division head’s comments</h2>
        {editable ? (
          <Field label="What happened this month, and what is next?">
            {(p) => <Textarea {...p} rows={6} value={comment} onChange={(e) => setComment(e.target.value)} />}
          </Field>
        ) : (
          <p className="whitespace-pre-wrap text-muted">{c0 || "No comments."}</p>
        )}
        {editable && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button size="sm" variant="soft" disabled={busy} onClick={() => send("save", "Draft saved.")}>
              Save draft
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={async () => {
                if (
                  await dialogs.confirm({
                    title: "Submit this report?",
                    message: "The numbers are frozen when you submit, and the Group is notified.",
                    confirmLabel: "Submit",
                  })
                )
                  send("submit", "Report submitted.");
              }}
            >
              Submit for review
            </Button>
          </div>
        )}
      </div>
      {(status === "submitted" || status === "reviewed") && (
        <div className="space-y-3 rounded-card bg-card p-5 shadow-sm">
          <h2 className="!text-[1.0625rem] !font-semibold">Group review</h2>
          {canReview && status === "submitted" ? (
            <>
              <Field label="Review comments">
                {(p) => <Textarea {...p} rows={4} value={rc} onChange={(e) => setRc(e.target.value)} />}
              </Field>
              <Button size="sm" loading={busy} onClick={() => send("review", "Report marked as reviewed.")}>
                Mark as reviewed
              </Button>
            </>
          ) : (
            <p className="whitespace-pre-wrap text-muted">
              {r0 || (status === "reviewed" ? "Reviewed." : "Waiting for review.")}
            </p>
          )}
        </div>
      )}
      <Button variant="outline" size="sm" icon="file" onClick={() => window.print()}>
        Print or save as PDF
      </Button>
    </div>
  );
}
