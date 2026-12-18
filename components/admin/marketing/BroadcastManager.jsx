"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { fmtDate } from "@/lib/format";
import { Button, Badge, EmptyState } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";

export default function BroadcastManager({ items, audience }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const [f, setF] = useState(null);
  const save = async () => {
    if (
      await run(
        () => post("/api/admin/marketing/broadcasts", { action: "save", id: f.id, subject: f.subject, body: f.body }),
        "Draft saved."
      )
    )
      setF(null);
  };
  const send = async (b) => {
    const ok = await dialogs.confirm({
      title: b.status === "sending" ? "Send the next batch?" : `Send to ${audience} people?`,
      message: `“${b.subject}” goes to people who agreed to receive news and offers. Emails go out in batches of 40.`,
      confirmLabel: "Send",
    });
    if (ok) run(() => post("/api/admin/marketing/broadcasts", { action: "send", id: b.id }), "Sent.");
  };
  const del = async (b) => {
    if (await dialogs.confirm({ title: "Delete this draft?", confirmLabel: "Delete", danger: true }))
      run(() => post("/api/admin/marketing/broadcasts", { action: "delete", id: b.id }), "Draft deleted.");
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">
          {audience} customer{audience === 1 ? "" : "s"} agreed to receive news and offers.
        </p>
        <Button icon="plus" size="sm" onClick={() => setF({ subject: "", body: "" })}>
          New broadcast
        </Button>
      </div>
      {items.length ? (
        <ul className="space-y-3">
          {items.map((b) => (
            <li
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-line"
            >
              <div className="min-w-0">
                <p className="truncate text-lg">{b.subject}</p>
                <p className="text-sm text-muted">
                  {b.status === "sent"
                    ? `Sent to ${b.sent} · ${fmtDate(b.sentAt)}`
                    : b.status === "sending"
                      ? `Sending: ${b.sent} of ${b.total}`
                      : "Draft"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={b.status === "sent" ? "success" : b.status === "sending" ? "warning" : "neutral"} dot>
                  {b.status}
                </Badge>
                {b.status === "draft" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setF({ id: b.id, subject: b.subject, body: b.body })}
                    >
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => del(b)}>
                      Delete
                    </Button>
                  </>
                )}
                {b.status !== "sent" && (
                  <Button size="sm" icon="mail" disabled={busy || !audience} onClick={() => send(b)}>
                    {b.status === "sending" ? "Send next batch" : "Send"}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="mail" title="No broadcasts yet">
          Write a message to customers who agreed to hear from you.
        </EmptyState>
      )}
      <Drawer
        open={!!f}
        onClose={() => setF(null)}
        title={f?.id ? "Edit draft" : "New broadcast"}
        width="sm:max-w-lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setF(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} onClick={save}>
              Save draft
            </Button>
          </>
        }
      >
        {f && (
          <div className="space-y-4">
            <Field label="Subject" required>
              {(p) => <TextInput {...p} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />}
            </Field>
            <Field
              label="Message"
              required
              hint="Blank lines make new paragraphs. An unsubscribe link is added automatically."
            >
              {(p) => (
                <Textarea {...p} rows={10} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
              )}
            </Field>
          </div>
        )}
      </Drawer>
    </div>
  );
}
