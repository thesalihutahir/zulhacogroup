"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { naira } from "@/lib/format";
import { Button } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Select } from "@/components/ui/forms";
import { useAct } from "../useAct";

export default function BudgetsView({ cards, month, months, canManage }) {
  const router = useRouter(),
    { busy, run } = useAct();
  const [edit, setEdit] = useState(null),
    [vals, setVals] = useState({});
  const open = (c) => {
    setEdit(c);
    setVals(Object.fromEntries(EXPENSE_CATEGORIES.map((k) => [k, c.lines[k] || ""])));
  };
  const save = async () => {
    if (
      await run(
        () =>
          post("/api/admin/budgets", {
            division: edit.slug,
            month,
            lines: Object.fromEntries(
              Object.entries(vals).map(([k, v]) => [k, Number(String(v).replace(/,/g, "")) || 0])
            ),
          }),
        "Budget saved."
      )
    )
      setEdit(null);
  };
  return (
    <div className="space-y-5">
      <div className="max-w-xs">
        <Select
          value={month}
          onChange={(m) => router.push(`/admin/finance/budgets?month=${m}`)}
          options={months}
          ariaLabel="Month"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {cards.map((c) => {
          const cats = EXPENSE_CATEGORIES.filter((k) => c.lines[k] || c.spent[k]),
            totalB = Object.values(c.lines).reduce((a, b) => a + b, 0),
            totalS = Object.values(c.spent).reduce((a, b) => a + b, 0);
          return (
            <section key={c.slug} data-world={c.slug} className="rounded-card bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <span className="mb-2 block h-1 w-8 rounded-full bg-primary" />
                  <h2 className="!text-[1rem] !font-semibold">{c.name}</h2>
                  <p className="text-sm text-muted">
                    Spent {naira(totalS)}
                    {totalB ? ` of ${naira(totalB)}` : ""} (approved and paid)
                  </p>
                </div>
                {canManage && (
                  <Button size="sm" variant="soft" className="shrink-0" onClick={() => open(c)}>
                    Set budget
                  </Button>
                )}
              </div>
              {cats.length ? (
                <ul className="space-y-3">
                  {cats.map((k) => {
                    const b = c.lines[k] || 0,
                      s = c.spent[k] || 0,
                      pr = b ? Math.min(100, (s / b) * 100) : 0;
                    return (
                      <li key={k}>
                        <div className="mb-1 flex justify-between gap-3 text-sm">
                          <span>{k}</span>
                          <span className={b && s > b ? "text-danger-fg" : "text-muted"}>
                            {naira(s)}
                            {b ? ` of ${naira(b)}` : " · no budget"}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-panel">
                          <div
                            className={`h-full rounded-full transition-[width] duration-700 ${b && s > b ? "bg-danger-solid" : "bg-primary"}`}
                            style={{ width: `${b ? pr : s ? 100 : 0}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-muted">No budget or spending for this month.</p>
              )}
            </section>
          );
        })}
      </div>
      <Drawer
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit ? `${edit.name}: budget` : ""}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} onClick={save}>
              Save budget
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">Amount planned for each category this month. Leave empty for none.</p>
          {EXPENSE_CATEGORIES.map((k) => (
            <Field key={k} label={`${k} (₦)`}>
              {(p) => (
                <TextInput
                  {...p}
                  inputMode="decimal"
                  value={vals[k] ?? ""}
                  onChange={(e) => setVals({ ...vals, [k]: e.target.value })}
                />
              )}
            </Field>
          ))}
        </div>
      </Drawer>
    </div>
  );
}
