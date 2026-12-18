"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { useDialogs, useToast } from "@/components/ui/feedback";

export default function DataRights() {
  const dialogs = useDialogs(),
    toast = useToast(),
    [busy, setBusy] = useState(false);
  return (
    <div className="space-y-4 rounded-3xl bg-card p-6 shadow-sm ring-1 ring-line sm:p-8">
      <h2 className="!text-xl">Your data</h2>
      <p className="text-muted">
        You can download everything we hold about you, or ask us to erase it. Invoices must be kept for accounting and
        legal reasons.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" icon="download" href="/api/account/export">
          Download my data
        </Button>
        <Button
          variant="ghost"
          loading={busy}
          onClick={async () => {
            if (
              !(await dialogs.confirm({
                title: "Ask us to erase your data?",
                message: "A member of our team will review your request and confirm by email.",
                confirmLabel: "Send request",
                danger: true,
              }))
            )
              return;
            setBusy(true);
            try {
              const r = await post("/api/account/erase-request", {});
              toast.success(r.message);
            } catch (e) {
              toast.error(e.message);
            }
            setBusy(false);
          }}
        >
          Ask us to erase my data
        </Button>
      </div>
    </div>
  );
}
