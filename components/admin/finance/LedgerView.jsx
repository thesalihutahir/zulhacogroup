"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { ACCOUNTS, toMinor } from "@/lib/core/ledger.js";
import { fmtDate, naira } from "@/lib/format";
import { Badge, Button, DataTable, EmptyState, Icon } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Select, DatePicker } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";

const num = (v) => Number(String(v).replace(/,/g, "")) || 0;
const accOpts = ACCOUNTS.filter((a) => !a.retired).map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }));

export default function LedgerView({ journals, divisions, canPost, canClose, lockedThrough, months }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const [view, setView] = useState(null),
    [form, setForm] = useState(null),
    [lock, setLock] = useState(lockedThrough || "");
  const blank = () => ({
    date: new Date().toISOString().slice(0, 10),
    memo: "",
    lines: [
      { account: "1000", debit: "", credit: "", division: "" },
      { account: "4900", debit: "", credit: "", division: "" },
    ],
  });
  const dTot = (form?.lines || []).reduce((s, l) => s + toMinor(num(l.debit)), 0),
    cTot = (form?.lines || []).reduce((s, l) => s + toMinor(num(l.credit)), 0);
  const divOpts = [{ value: "", label: "No division" }, ...divisions.map((d) => ({ value: d.slug, label: d.name }))];
  const setL = (i, patch) => setForm({ ...form, lines: form.lines.map((l, n) => (n === i ? { ...l, ...patch } : l)) });
  const save = async () => {
    if (
      await run(
        () =>
          post("/api/admin/ledger", {
            action: "manual",
            date: form.date,
            memo: form.memo,
            lines: form.lines
              .filter((l) => num(l.debit) || num(l.credit))
              .map((l) => ({
                account: l.account,
                debit: num(l.debit),
                credit: num(l.credit),
                division: l.division || null,
              })),
          }),
        "Journal posted."
      )
    )
      setForm(null);
  };
  return (
    <div className="space-y-5">
      {canClose && (
        <div className="flex flex-wrap items-end gap-3 rounded-card bg-card p-5 shadow-sm">
          <div className="min-w-[220px] flex-1">
            <Field label="Books are closed through" hint="Nothing can be posted into closed months.">
              {(p) => (
                <Select
                  {...p}
                  value={lock}
                  onChange={setLock}
                  ariaLabel="Closed through"
                  options={[
                    { value: "", label: "Nothing closed" },
                    ...months.map((m) => ({ value: m.value, label: m.label })),
                  ]}
                />
              )}
            </Field>
          </div>
          <Button
            size="sm"
            variant="soft"
            disabled={busy || lock === (lockedThrough || "")}
            onClick={() => run(() => post("/api/admin/ledger", { action: "lock", month: lock }), "Period updated.")}
          >
            Save
          </Button>
        </div>
      )}
      {canPost && (
        <div className="flex justify-end">
          <Button icon="plus" size="sm" onClick={() => setForm(blank())}>
            Manual journal
          </Button>
        </div>
      )}
      <DataTable
        rows={journals}
        empty={
          <EmptyState icon="book" title="No journals yet">
            Invoices, payments, expenses and donations post here automatically.
          </EmptyState>
        }
        columns={[
          { key: "date", label: "Date", render: (j) => fmtDate(j.date).split(",")[0] },
          {
            key: "memo",
            label: "Description",
            render: (j) => (
              <button type="button" className="text-left underline" onClick={() => setView(j)}>
                {j.memo}
              </button>
            ),
          },
          { key: "source", label: "Source", render: (j) => j.source?.type || "" },
          { key: "total", label: "Amount", render: (j) => naira(j.total / 100) },
          {
            key: "reversed",
            label: "",
            render: (j) =>
              j.reversed ? (
                <Badge tone="neutral">Reversed</Badge>
              ) : String(j.id).startsWith("reverse-") ? (
                <Badge tone="info">Reversal</Badge>
              ) : null,
          },
        ]}
      />
      <Drawer
        open={!!view}
        onClose={() => setView(null)}
        title={view?.memo || ""}
        width="sm:max-w-xl"
        footer={
          view && canPost && !view.reversed && !String(view.id).startsWith("reverse-") ? (
            <Button
              variant="danger"
              size="sm"
              onClick={async () => {
                const reason = await dialogs.prompt({
                  title: "Reverse this journal?",
                  label: "Reason",
                  confirmLabel: "Reverse",
                });
                if (
                  reason !== null &&
                  (await run(
                    () => post("/api/admin/ledger", { action: "reverse", id: view.id, reason }),
                    "Journal reversed."
                  ))
                )
                  setView(null);
              }}
            >
              Reverse journal
            </Button>
          ) : null
        }
      >
        {view && (
          <div className="space-y-3">
            <p className="text-sm text-muted">
              {fmtDate(view.date)} · {view.by || ""}
            </p>
            <table className="table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Division</th>
                  <th className="text-right">Debit</th>
                  <th className="text-right">Credit</th>
                </tr>
              </thead>
              <tbody>
                {view.lines.map((l, i) => (
                  <tr key={i}>
                    <td>
                      {l.account} {ACCOUNTS.find((a) => a.code === l.account)?.name}
                    </td>
                    <td>{l.division || ""}</td>
                    <td className="text-right">{l.debit ? naira(l.debit / 100) : ""}</td>
                    <td className="text-right">{l.credit ? naira(l.credit / 100) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!form}
        onClose={() => setForm(null)}
        title="Manual journal"
        width="sm:max-w-2xl"
        footer={
          <>
            <span className={`mr-auto text-sm ${dTot === cTot && dTot > 0 ? "text-success-fg" : "text-danger-fg"}`}>
              {dTot === cTot && dTot > 0 ? "Balanced" : `Debits ${naira(dTot / 100)} · Credits ${naira(cTot / 100)}`}
            </span>
            <Button variant="outline" size="sm" onClick={() => setForm(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              disabled={dTot !== cTot || dTot === 0 || form?.memo.length < 3}
              onClick={save}
            >
              Post journal
            </Button>
          </>
        }
      >
        {form && (
          <div className="space-y-4">
            <p className="rounded-xl bg-warning-bg p-3 text-sm text-warning-fg">
              Manual journals change your books. Use them for adjustments your accountant has agreed, and write a clear
              description.
            </p>
            <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
              <Field label="Date">
                {(p) => <DatePicker {...p} value={form.date} onChange={(v) => setForm({ ...form, date: v })} />}
              </Field>
              <Field label="Description" required>
                {(p) => (
                  <TextInput {...p} value={form.memo} onChange={(e) => setForm({ ...form, memo: e.target.value })} />
                )}
              </Field>
            </div>
            <div className="space-y-3">
              {form.lines.map((l, i) => (
                <div
                  key={i}
                  className="grid gap-2 rounded-2xl bg-panel/50 p-3 sm:grid-cols-[1.4fr_1fr_110px_110px_auto]"
                >
                  <Select
                    value={l.account}
                    onChange={(v) => setL(i, { account: v })}
                    options={accOpts}
                    ariaLabel="Account"
                    searchable
                  />
                  <Select
                    value={l.division || ""}
                    onChange={(v) => setL(i, { division: v })}
                    options={divOpts}
                    ariaLabel="Division"
                  />
                  <TextInput
                    aria-label="Debit"
                    inputMode="decimal"
                    placeholder="Debit ₦"
                    value={l.debit}
                    onChange={(e) => setL(i, { debit: e.target.value, credit: e.target.value ? "" : l.credit })}
                  />
                  <TextInput
                    aria-label="Credit"
                    inputMode="decimal"
                    placeholder="Credit ₦"
                    value={l.credit}
                    onChange={(e) => setL(i, { credit: e.target.value, debit: e.target.value ? "" : l.debit })}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Remove"
                    disabled={form.lines.length <= 2}
                    onClick={() => setForm({ ...form, lines: form.lines.filter((_, n) => n !== i) })}
                  >
                    <Icon name="trash" size={16} />
                  </Button>
                </div>
              ))}
              <Button
                variant="soft"
                size="sm"
                icon="plus"
                onClick={() =>
                  setForm({ ...form, lines: [...form.lines, { account: "1000", debit: "", credit: "", division: "" }] })
                }
              >
                Add a line
              </Button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
