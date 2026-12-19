"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { fmtDate } from "@/lib/format";
import { Badge, Button, EmptyState } from "@/components/ui/core";
import { Field, TextInput } from "@/components/ui/forms";
import { useDialogs, useToast } from "@/components/ui/feedback";
import { useAct } from "./useAct";

function download(name, obj) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function PrivacyView({ requests }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs(),
    toast = useToast();
  const [email, setEmail] = useState("");
  const exp = async (e) => {
    try {
      const r = await post("/api/admin/privacy", { action: "export", email: e });
      download(`customer-data-${e.replace(/[^a-z0-9]/gi, "_")}.json`, r.data);
      toast.success("Export downloaded.");
    } catch (x) {
      toast.error(x.message);
    }
  };
  const erase = async (e, requestId) => {
    const typed = await dialogs.prompt({
      title: `Erase data for ${e}?`,
      message:
        "Requests, orders, messages, donations and job applications are erased or anonymised. Invoices and payments are kept for accounting. This cannot be undone. Type the email to confirm.",
      label: "Customer email",
      confirmLabel: "Erase data",
      danger: true,
    });
    if (typed !== null) run(() => post("/api/admin/privacy", { action: "erase", email: e, confirm: typed, requestId }));
  };
  return (
    <div className="max-w-3xl space-y-6">
      <section className="space-y-4 rounded-card bg-card p-5 shadow-sm sm:p-7">
        <h2 className="!text-[1.0625rem] !font-semibold">Look up a customer</h2>
        <Field label="Customer email">
          {(p) => <TextInput {...p} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" icon="download" disabled={!email} onClick={() => exp(email)}>
            Export their data
          </Button>
          <Button variant="danger" disabled={!email || busy} onClick={() => erase(email)}>
            Erase their data…
          </Button>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="!text-[1.0625rem] !font-semibold">Requests from customers</h2>
        {requests.length ? (
          <ul className="space-y-3">
            {requests.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-card p-5 shadow-sm"
              >
                <div>
                  <p>{r.email}</p>
                  <p className="text-sm text-muted">Asked {fmtDate(r.createdMs)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {r.status !== "open" ? (
                    <Badge tone={r.status === "done" ? "success" : "neutral"} dot>
                      {r.status === "done" ? "Done" : "Dismissed"}
                    </Badge>
                  ) : (
                    <>
                      <Button size="sm" variant="outline" onClick={() => exp(r.email)}>
                        Export
                      </Button>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => erase(r.email, r.id)}>
                        Erase
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          run(() => post("/api/admin/privacy", { action: "dismiss", requestId: r.id }), "Dismissed.")
                        }
                      >
                        Dismiss
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon="shield" title="No requests">
            Customers can ask for their data to be erased from their account page.
          </EmptyState>
        )}
      </section>
      <p className="text-sm text-muted">
        Exports include everything held about the email, including staff messages. Erasure keeps invoices, payments and
        the accounts, which must be retained. Uploaded files are not deleted automatically.
      </p>
    </div>
  );
}
