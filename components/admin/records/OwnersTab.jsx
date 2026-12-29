"use client";
import { useState } from "react";
import { Button, DataTable, EmptyState } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Select, DatePicker } from "@/components/ui/forms";
import { useRecords, Amount, num, nn, METHODS, CATEGORIES, Day, useMayEdit } from "./parts";

export const OWNER_TYPES = [
  { value: "in_loan", label: "Put money into the company (to be paid back)" },
  { value: "paid_expense", label: "Paid a company cost from their own pocket" },
  { value: "out", label: "Took money out of the company" },
  { value: "in_capital", label: "Paid for shares" },
  { value: "dividend", label: "Received a dividend (share of profit)" },
];
const SIGN = { in_loan: 1, paid_expense: 1, out: -1 };

export default function OwnersTab({ entries, divisions, today }) {
  const may = useMayEdit();
  const { busy, call } = useRecords();
  const [nw, setNw] = useState(null);
  const owners = [...new Set(entries.map((e) => e.owner))].sort();
  const summary = owners.map((o) => {
    const mine = entries.filter((e) => e.owner === o),
      sum = (t) => mine.filter((e) => e.type === t).reduce((s, e) => s + Number(e.amount), 0);
    return {
      id: o,
      owner: o,
      balance: mine.reduce((s, e) => s + (SIGN[e.type] || 0) * Number(e.amount), 0),
      capital: sum("in_capital"),
      dividends: sum("dividend"),
    };
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          Every naira an owner puts in or takes out. Money taken out is not profit: it reduces what the company owes
          them, and if it goes past that, the owner owes the company.
        </p>
        {may && (
          <Button
            icon="plus"
            size="sm"
            onClick={() =>
              setNw({
                owner: owners[0] || "",
                type: "in_loan",
                amount: "",
                date: today,
                method: "transfer",
                category: "Materials and supplies",
                division: "group",
                note: "",
              })
            }
          >
            Record owners&apos; money
          </Button>
        )}
      </div>
      {summary.length > 0 && (
        <DataTable
          rows={summary}
          columns={[
            { key: "owner", label: "Owner" },
            {
              key: "balance",
              label: "Where they stand",
              render: (s) =>
                s.balance > 0
                  ? `Company owes them ${nn(s.balance)}`
                  : s.balance < 0
                    ? `They owe the company ${nn(-s.balance)}`
                    : "Even",
            },
            { key: "capital", label: "Paid for shares", render: (s) => (s.capital ? nn(s.capital) : "") },
            { key: "dividends", label: "Dividends", render: (s) => (s.dividends ? nn(s.dividends) : "") },
          ]}
        />
      )}
      <DataTable
        rows={entries}
        empty={<EmptyState icon="users" title="Nothing recorded yet" />}
        columns={[
          { key: "date", label: "Date", render: (x) => <Day v={x.date} /> },
          { key: "owner", label: "Owner" },
          {
            key: "type",
            label: "What",
            render: (e) => (
              <span>
                {OWNER_TYPES.find((t) => t.value === e.type)?.label}
                {e.type === "paid_expense" && e.category ? ` · ${e.category}` : ""}
                {e.note && <span className="block text-xs text-muted">{e.note}</span>}
              </span>
            ),
          },
          { key: "amount", label: "Amount", render: (e) => nn(e.amount) },
        ]}
      />
      <Drawer
        open={!!nw}
        onClose={() => setNw(null)}
        title="Record owners' money"
        footer={
          nw && (
            <>
              <Button variant="outline" size="sm" onClick={() => setNw(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!nw.owner || !num(nw.amount)}
                onClick={async () => {
                  const entry = {
                    ...nw,
                    amount: num(nw.amount),
                    category: nw.type === "paid_expense" ? nw.category : null,
                  };
                  if (await call("owner.record", { entry }, "Recorded.")) setNw(null);
                }}
              >
                Record
              </Button>
            </>
          )
        }
      >
        {nw && (
          <div className="space-y-4">
            <Field label="Owner" required hint="Use the same spelling every time.">
              {(p) => (
                <>
                  <TextInput
                    {...p}
                    list="owner-names"
                    value={nw.owner}
                    onChange={(e) => setNw({ ...nw, owner: e.target.value })}
                  />
                  <datalist id="owner-names">
                    {owners.map((o) => (
                      <option key={o} value={o} />
                    ))}
                  </datalist>
                </>
              )}
            </Field>
            <Field label="What happened">
              {(p) => (
                <Select
                  {...p}
                  value={nw.type}
                  onChange={(v) => setNw({ ...nw, type: v })}
                  options={OWNER_TYPES}
                  ariaLabel="What happened"
                />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Amount label="Amount (₦)" required value={nw.amount} onChange={(v) => setNw({ ...nw, amount: v })} />
              <Field label="Date">
                {(p) => <DatePicker {...p} value={nw.date} onChange={(v) => setNw({ ...nw, date: v })} />}
              </Field>
            </div>
            {nw.type === "paid_expense" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Spent on">
                  {(p) => (
                    <Select
                      {...p}
                      value={nw.category}
                      onChange={(v) => setNw({ ...nw, category: v })}
                      options={CATEGORIES}
                      ariaLabel="Spent on"
                    />
                  )}
                </Field>
                <Field label="Division">
                  {(p) => (
                    <Select
                      {...p}
                      value={nw.division}
                      onChange={(v) => setNw({ ...nw, division: v })}
                      options={divisions}
                      ariaLabel="Division"
                    />
                  )}
                </Field>
              </div>
            ) : (
              <Field label={nw.type === "out" || nw.type === "dividend" ? "Paid from" : "Paid into"}>
                {(p) => (
                  <Select
                    {...p}
                    value={nw.method}
                    onChange={(v) => setNw({ ...nw, method: v })}
                    options={METHODS}
                    ariaLabel="Account"
                  />
                )}
              </Field>
            )}
            <Field label="Note">
              {(p) => <TextInput {...p} value={nw.note} onChange={(e) => setNw({ ...nw, note: e.target.value })} />}
            </Field>
            {nw.type === "dividend" && (
              <p className="text-sm text-muted">
                A dividend should follow a directors&apos; resolution and only come out of profit. Record the resolution
                in Governance.
              </p>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
