"use client";
import { useState } from "react";
import { Badge, Button, DataTable, EmptyState } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, DatePicker } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useRecords, Amount, Attach, num, kn, nn, METHODS, ASSET_TYPES, LIFE, Day, useMayEdit } from "./parts";

const FUNDING = [
  { value: "transfer", label: "Paid from Moniepoint" },
  { value: "jaiz", label: "Paid from Jaiz" },
  { value: "cash", label: "Paid from petty cash" },
  { value: "credit", label: "Not paid yet (we owe the supplier)" },
  { value: "owner", label: "Paid by an owner personally" },
  { value: "opening", label: "Already owned when the books started" },
];
const STATUS = { in_use: ["success", "In use"], sold: ["neutral", "Sold"], written_off: ["warning", "Written off"] };

export default function AssetsTab({ assets, divisions, today }) {
  const may = useMayEdit();
  const { busy, call } = useRecords(),
    dialogs = useDialogs();
  const [nw, setNw] = useState(null),
    [ed, setEd] = useState(null),
    [out, setOut] = useState(null);
  const live = assets.filter((a) => a.status === "in_use");
  const blank = () => ({
    name: "",
    category: "Computer",
    division: divisions[0]?.value || "group",
    serial: "",
    location: "",
    boughtOn: today,
    cost: "",
    residual: "",
    lifeYears: String(LIFE.Computer),
    funding: "transfer",
    supplier: "",
    notes: "",
  });
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Cost of assets in use", nn(live.reduce((t, a) => t + Number(a.cost), 0))],
          ["Value in the books today", kn(live.reduce((t, a) => t + a.bookValueKobo, 0))],
          ["Depreciation each month", kn(live.reduce((t, a) => t + a.monthlyKobo, 0))],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-card p-4 shadow-sm">
            <p className="text-sm text-muted">{l}</p>
            <p className="text-lg font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          Every machine, computer and solar kit the company owns. Its value falls a little each month (depreciation),
          posted automatically when the month&apos;s books are prepared.
        </p>
        {may && (
          <Button icon="plus" size="sm" onClick={() => setNw(blank())}>
            Add an asset
          </Button>
        )}
      </div>
      <DataTable
        rows={assets}
        empty={<EmptyState icon="box" title="No assets recorded yet" />}
        columns={[
          {
            key: "name",
            label: "Asset",
            render: (a) => (
              <button type="button" className="text-left underline" onClick={() => setEd({ ...a })}>
                {a.name}
                <span className="inline-block w-full text-xs text-muted">
                  {a.category}
                  {a.serial ? ` · ${a.serial}` : ""}
                  {a.loanId ? " · Murabaha" : ""}
                </span>
              </button>
            ),
          },
          { key: "boughtOn", label: "Bought", render: (x) => <Day v={x.boughtOn} /> },
          { key: "cost", label: "Cost", render: (a) => nn(a.cost) },
          { key: "bv", label: "Value now", render: (a) => (a.status === "in_use" ? kn(a.bookValueKobo) : "") },
          {
            key: "status",
            label: "",
            render: (a) => (
              <Badge tone={STATUS[a.status]?.[0]} dot>
                {STATUS[a.status]?.[1]}
              </Badge>
            ),
          },
        ]}
      />

      <Drawer
        open={!!nw}
        onClose={() => setNw(null)}
        title="Add an asset"
        width="sm:max-w-xl"
        footer={
          nw && (
            <>
              <Button variant="outline" size="sm" onClick={() => setNw(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!nw.name || !num(nw.cost)}
                onClick={async () => {
                  const ok = await call(
                    "asset.create",
                    {
                      asset: {
                        ...nw,
                        cost: num(nw.cost),
                        residual: num(nw.residual),
                        lifeYears: num(nw.lifeYears),
                      },
                    },
                    "Asset added."
                  );
                  if (ok) setNw(null);
                }}
              >
                Add
              </Button>
            </>
          )
        }
      >
        {nw && (
          <div className="space-y-4">
            <Field label="What is it?" required>
              {(p) => (
                <TextInput
                  {...p}
                  value={nw.name}
                  onChange={(e) => setNw({ ...nw, name: e.target.value })}
                  placeholder="HP laptop"
                />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Type">
                {(p) => (
                  <Select
                    {...p}
                    value={nw.category}
                    onChange={(v) => setNw({ ...nw, category: v, lifeYears: String(LIFE[v] || 3) })}
                    options={ASSET_TYPES}
                    ariaLabel="Type"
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
              <Field label={nw.funding === "opening" ? "Date it enters the books" : "Bought on"} required>
                {(p) => <DatePicker {...p} value={nw.boughtOn} onChange={(v) => setNw({ ...nw, boughtOn: v })} />}
              </Field>
              <Amount
                label={nw.funding === "opening" ? "What it is worth today (₦)" : "Cost (₦)"}
                required
                value={nw.cost}
                onChange={(v) => setNw({ ...nw, cost: v })}
              />
              <Amount
                label="Useful life (years)"
                value={nw.lifeYears}
                onChange={(v) => setNw({ ...nw, lifeYears: v })}
                hint="0 for land, which is not depreciated"
              />
              <Amount
                label="Worth at the end of its life (₦)"
                value={nw.residual}
                onChange={(v) => setNw({ ...nw, residual: v })}
              />
            </div>
            <Field label="How was it paid for?">
              {(p) => (
                <Select
                  {...p}
                  value={nw.funding}
                  onChange={(v) => setNw({ ...nw, funding: v })}
                  options={FUNDING}
                  ariaLabel="Paid"
                />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Serial number">
                {(p) => (
                  <TextInput {...p} value={nw.serial} onChange={(e) => setNw({ ...nw, serial: e.target.value })} />
                )}
              </Field>
              <Field label="Where it is kept">
                {(p) => (
                  <TextInput {...p} value={nw.location} onChange={(e) => setNw({ ...nw, location: e.target.value })} />
                )}
              </Field>
            </div>
            <Field label="Bought from">
              {(p) => (
                <TextInput {...p} value={nw.supplier} onChange={(e) => setNw({ ...nw, supplier: e.target.value })} />
              )}
            </Field>
            {num(nw.cost) > 0 && num(nw.lifeYears) > 0 && (
              <p className="text-sm text-muted">
                It will lose about {nn((num(nw.cost) - num(nw.residual)) / (num(nw.lifeYears) * 12))} of value a month,
                from the month after it is bought.
              </p>
            )}
          </div>
        )}
      </Drawer>

      <Drawer
        open={!!ed}
        onClose={() => setEd(null)}
        title={ed?.name || ""}
        width="sm:max-w-xl"
        footer={
          may &&
          ed && (
            <>
              {ed.status === "in_use" && (
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() =>
                    setOut({ id: ed.id, name: ed.name, date: today, proceeds: "", method: "transfer", reason: "" })
                  }
                >
                  Sell or write off
                </Button>
              )}
              {ed.status === "in_use" && !ed.loanId && !ed.depreciatedKobo && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={async () => {
                    if (
                      (await dialogs.confirm({
                        title: "Remove this asset?",
                        message: "Use this only for an asset entered by mistake. Its ledger entry is reversed.",
                        confirmLabel: "Remove",
                        danger: true,
                      })) &&
                      (await call("asset.remove", { id: ed.id }, "Removed."))
                    )
                      setEd(null);
                  }}
                >
                  Remove
                </Button>
              )}
              <Button
                size="sm"
                loading={busy}
                onClick={async () => {
                  if (
                    await call("asset.update", {
                      id: ed.id,
                      asset: {
                        name: ed.name,
                        serial: ed.serial || "",
                        location: ed.location || "",
                        notes: ed.notes || "",
                      },
                    })
                  )
                    setEd(null);
                }}
              >
                Save
              </Button>
            </>
          )
        }
      >
        {ed && (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[
                ["Type", ed.category],
                ["Division", divisions.find((d) => d.value === ed.division)?.label || ed.division],
                [ed.funding === "opening" ? "Entered the books" : "Bought", ed.boughtOn],
                ["Cost", nn(ed.cost)],
                ["Depreciation so far", kn(ed.depreciatedKobo)],
                ["Value now", kn(ed.bookValueKobo)],
                ["Useful life", `${ed.lifeYears} years`],
                ["Paid", FUNDING.find((f) => f.value === ed.funding)?.label || "Through a Murabaha"],
              ].map(([l, v]) => (
                <div key={l}>
                  <dt className="text-muted">{l}</dt>
                  <dd className="tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            {ed.disposal && (
              <p className="text-sm">
                {ed.status === "sold"
                  ? `Sold on ${ed.disposedOn} for ${nn(ed.disposal.proceeds)}`
                  : `Written off on ${ed.disposedOn}`}
                {ed.disposal.reason ? `: ${ed.disposal.reason}` : ""}
              </p>
            )}
            {may ? (
              <>
                <Field label="Name">
                  {(p) => <TextInput {...p} value={ed.name} onChange={(e) => setEd({ ...ed, name: e.target.value })} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Serial number">
                    {(p) => (
                      <TextInput
                        {...p}
                        value={ed.serial || ""}
                        onChange={(e) => setEd({ ...ed, serial: e.target.value })}
                      />
                    )}
                  </Field>
                  <Field label="Where it is kept">
                    {(p) => (
                      <TextInput
                        {...p}
                        value={ed.location || ""}
                        onChange={(e) => setEd({ ...ed, location: e.target.value })}
                      />
                    )}
                  </Field>
                </div>
                <Field label="Notes">
                  {(p) => (
                    <Textarea
                      {...p}
                      rows={2}
                      value={ed.notes || ""}
                      onChange={(e) => setEd({ ...ed, notes: e.target.value })}
                    />
                  )}
                </Field>
              </>
            ) : (
              [
                ["Serial number", ed.serial],
                ["Where it is kept", ed.location],
                ["Notes", ed.notes],
              ]
                .filter(([, v]) => v)
                .map(([l, v]) => (
                  <p key={l} className="text-sm">
                    <span className="text-muted">{l}:</span> {v}
                  </p>
                ))
            )}
            <Attach scope="asset" id={ed.id} files={ed.files} />
          </div>
        )}
      </Drawer>

      <Drawer
        open={!!out}
        onClose={() => setOut(null)}
        title={out ? `Sell or write off: ${out.name}` : ""}
        footer={
          out && (
            <>
              <Button variant="outline" size="sm" onClick={() => setOut(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!out.reason}
                onClick={async () => {
                  if (
                    await call(
                      "asset.dispose",
                      {
                        id: out.id,
                        disposal: {
                          date: out.date,
                          proceeds: num(out.proceeds),
                          method: out.method,
                          reason: out.reason,
                        },
                      },
                      "Recorded."
                    )
                  ) {
                    setOut(null);
                    setEd(null);
                  }
                }}
              >
                Record
              </Button>
            </>
          )
        }
      >
        {out && (
          <div className="space-y-4">
            <Field label="Date">
              {(p) => <DatePicker {...p} value={out.date} onChange={(v) => setOut({ ...out, date: v })} />}
            </Field>
            <Amount
              label="Sold for (₦), 0 if scrapped or lost"
              value={out.proceeds}
              onChange={(v) => setOut({ ...out, proceeds: v })}
            />
            {num(out.proceeds) > 0 && (
              <Field label="Money received into">
                {(p) => (
                  <Select
                    {...p}
                    value={out.method}
                    onChange={(v) => setOut({ ...out, method: v })}
                    options={METHODS}
                    ariaLabel="Received into"
                  />
                )}
              </Field>
            )}
            <Field label="Why" required>
              {(p) => (
                <TextInput
                  {...p}
                  value={out.reason}
                  onChange={(e) => setOut({ ...out, reason: e.target.value })}
                  placeholder="Replaced, broken, stolen"
                />
              )}
            </Field>
          </div>
        )}
      </Drawer>
    </div>
  );
}
