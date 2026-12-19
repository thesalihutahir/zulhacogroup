"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { METRICS, fmtMetric } from "@/lib/kpis";
import { progress } from "@/lib/core/metrics.js";
import { Button } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Select } from "@/components/ui/forms";
import { useAct } from "./useAct";

export default function TargetsView({ cards, month, months, canManage }) {
  const router = useRouter(),
    { busy, run } = useAct();
  const [edit, setEdit] = useState(null),
    [vals, setVals] = useState({});
  const open = (c) => {
    setEdit(c);
    setVals(Object.fromEntries(METRICS.map((m) => [m.key, c.targets?.[m.key] ?? ""])));
  };
  const save = () =>
    run(
      () =>
        post("/api/admin/targets", {
          division: edit.slug,
          month,
          metrics: Object.fromEntries(
            METRICS.map((m) => [m.key, vals[m.key] === "" ? null : Number(String(vals[m.key]).replace(/,/g, ""))])
          ),
        }),
      "Targets saved."
    ).then((ok) => ok && setEdit(null));
  return (
    <div className="space-y-5">
      <div className="max-w-xs">
        <Select
          value={month}
          onChange={(m) => router.push(`/admin/targets?month=${m}`)}
          options={months}
          ariaLabel="Month"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {cards.map((c) => (
          <section key={c.slug} data-world={c.slug} className="rounded-card bg-card p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <span className="mb-2 block h-1 w-8 rounded-full bg-primary" />
                <h2 className="!text-[1.0625rem] !font-semibold">{c.name}</h2>
              </div>
              {canManage && (
                <Button size="sm" variant="soft" onClick={() => open(c)}>
                  Set targets
                </Button>
              )}
            </div>
            <ul className="space-y-4">
              {METRICS.map((m) => {
                const a = c.actuals[m.key],
                  t = c.targets?.[m.key],
                  pr = progress(a, t, m.lowerIsBetter);
                return (
                  <li key={m.key}>
                    <div className="mb-1 flex justify-between gap-3 text-sm">
                      <span>{m.label}</span>
                      <span className="text-muted">
                        {fmtMetric(m, a)}
                        {t !== undefined && t !== null ? ` of ${fmtMetric(m, t)}` : " · no target"}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-panel">
                      <div
                        className={`h-full rounded-full transition-[width] duration-700 ease-out ${pr === null ? "" : pr >= 100 ? "bg-success-solid" : "bg-primary"}`}
                        style={{ width: `${pr ?? 0}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <Drawer
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit ? `${edit.name}: targets` : ""}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} onClick={save}>
              Save targets
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Leave a field empty for no target. For response time, the target is the maximum average in minutes.
          </p>
          {METRICS.map((m) => (
            <Field key={m.key} label={m.label}>
              {(p) => (
                <TextInput
                  {...p}
                  inputMode="decimal"
                  value={vals[m.key] ?? ""}
                  onChange={(e) => setVals({ ...vals, [m.key]: e.target.value })}
                />
              )}
            </Field>
          ))}
        </div>
      </Drawer>
    </div>
  );
}
