"use client";
import { useState } from "react";
import Link from "@/components/ui/Link";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { play } from "@/lib/sound";
import { Button, Icon } from "@/components/ui/core";
import { IconCircle } from "@/components/ui/app";
import { Head, Item, Items } from "@/components/ui/rows";
import { PaperMenu } from "@/components/docs/PaperButtons";
import { Field, Select } from "@/components/ui/forms";
import { Drawer } from "@/components/ui/overlay";
import { Hint } from "@/components/admin/jobs/parts";
import { useAct } from "@/components/admin/useAct";
import LinkTabs from "./LinkTabs";

const url = (p) => `/admin/finance/books${p ? `?${new URLSearchParams(p)}` : ""}`;

/** Reports (approved 27 Dec 2026): five reports for a period, then closing the month. */
export default function ReportsView({ period, periods, from, to, months, reports, close, closed }) {
  const router = useRouter(),
    { busy, run } = useAct();
  const [asking, setAsking] = useState(false);
  const pick = (x) => router.push(url({ p: "pick", from, to, ...x }), { scroll: false });
  const shut = async () => {
    const r = await run(() => post("/api/admin/ledger", { action: "close", month: close.month }));
    play(r ? "success" : "error", { voice: "admin" });
    if (r) setAsking(false);
  };
  return (
    <div className="max-w-3xl">
      <LinkTabs
        label="Period"
        value={period}
        tabs={periods.map((p) => ({ ...p, href: url(p.id && { p: p.id, ...(p.id === "pick" ? { from, to } : {}) }) }))}
      />
      {period === "pick" && (
        <div className="soft-fields mt-3 grid grid-cols-2 gap-3 rounded-card bg-card p-[18px] shadow-sm">
          <Field label="From" className="min-w-0">
            {(f) => (
              <Select
                id={f.id}
                value={from}
                ariaLabel="From"
                options={months}
                onChange={(v) => pick({ from: v, to: v > to ? v : to })}
              />
            )}
          </Field>
          <Field label="To" className="min-w-0">
            {(f) => (
              <Select
                id={f.id}
                value={to}
                ariaLabel="To"
                options={months}
                onChange={(v) => pick({ to: v, from: v < from ? v : from })}
              />
            )}
          </Field>
        </div>
      )}
      <ul aria-label="Reports" className="rows-in mt-3 divide-y divide-line/60 rounded-card bg-card p-1.5 shadow-sm">
        {reports.map((r) => {
          const Main = r.view ? Link : "a";
          return (
            <li key={r.id} className="flex items-center">
              <Main
                href={r.view || r.file}
                className="flex min-h-[66px] min-w-0 flex-1 items-center gap-3 rounded-row py-3 pl-3 text-fg no-underline press hover:bg-tint/60 active:bg-tint"
              >
                <IconCircle icon={r.icon} size={42} />
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold leading-snug tracking-[-0.01em]">{r.title}</span>
                  <span className="block text-[13px] leading-snug text-muted">{r.sub}</span>
                </span>
              </Main>
              {r.paper ? (
                <PaperMenu
                  iconOnly
                  href={r.paper}
                  csv={r.file}
                  title={r.title}
                  label={`Save or print ${r.title.toLowerCase()}`}
                />
              ) : (
                <a
                  href={r.file}
                  aria-label={`Download ${r.title.toLowerCase()} as a spreadsheet`}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg transition-colors hover:bg-tint active:scale-90"
                >
                  <Icon name="download" size={18} />
                </a>
              )}
            </li>
          );
        })}
      </ul>
      {(close || closed.length > 0) && <Head title="Month end" />}
      {(close || closed.length > 0) && (
        <Items label="Month end">
          {close && (
            <Item
              icon="lock"
              tone="warning"
              title={close.title}
              sub={close.sub}
              {...(close.canClose ? { onClick: () => setAsking(true) } : {})}
            />
          )}
          {closed.map((m) => (
            <Item
              key={m.month}
              href={m.href}
              icon="check"
              tone="success"
              title={m.title}
              sub={m.sub}
              status="Locked"
              statusTone="success"
            />
          ))}
        </Items>
      )}
      <Drawer
        open={asking}
        onClose={() => setAsking(false)}
        title={close?.title || ""}
        footer={
          close?.ready ? (
            <Button className="flex-1" loading={busy} onClick={shut}>
              {close.title}
            </Button>
          ) : close?.match ? (
            <Button className="flex-1" href={close.match}>
              Match with the bank
            </Button>
          ) : null
        }
      >
        {close && (
          <div className="space-y-4">
            {close.problem ? (
              <p className="rounded-card bg-warning-bg p-4 text-warning-fg">{close.problem}</p>
            ) : (
              <p>Every bank payment is matched and the books agree, so this month can be closed.</p>
            )}
            <Hint icon="lock">
              Once a month is closed, nothing can be added to it or changed in it. A mistake found later is corrected
              with a new entry in the month you find it.
            </Hint>
          </div>
        )}
      </Drawer>
    </div>
  );
}
