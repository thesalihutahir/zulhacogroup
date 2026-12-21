"use client";
import Link from "next/link";
import { useState } from "react";
import { IconButton, Badge } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const pad = (n) => String(n).padStart(2, "0");

const MARKETING_LEGEND = [
  { label: "Posts", kind: "post" },
  { label: "Campaigns", kind: "campaign" },
];

/** Generic month grid. items: [{id, date:"YYYY-MM-DD", label, href, tone, kind}]; legend: [{label, kind}] */
export default function MonthCalendar({ items, legend = MARKETING_LEGEND }) {
  const now = new Date(),
    [y, setY] = useState(now.getFullYear()),
    [m, setM] = useState(now.getMonth()),
    [day, setDay] = useState(null);
  const lead = (new Date(y, m, 1).getDay() + 6) % 7,
    days = new Date(y, m + 1, 0).getDate();
  const go = (d) => {
    const x = new Date(y, m + d, 1);
    setY(x.getFullYear());
    setM(x.getMonth());
  };
  const key = (d) => `${y}-${pad(m + 1)}-${pad(d)}`,
    on = (d) => items.filter((i) => i.date === key(d));
  return (
    <div className="rounded-card bg-card p-4 shadow-sm sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <IconButton icon="left" label="Previous month" onClick={() => go(-1)} />
        <p className="text-lg">
          {MONTHS[m]} {y}
        </p>
        <IconButton icon="right" label="Next month" onClick={() => go(1)} />
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }).map((_, i) => (
          <div key={"b" + i} />
        ))}
        {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
          const l = on(d);
          return (
            <button
              key={d}
              type="button"
              disabled={!l.length}
              onClick={() => setDay(d)}
              className={`flex min-h-[56px] flex-col items-center gap-1 rounded-xl p-1 text-sm transition sm:min-h-[84px] sm:items-start sm:p-2 ${l.length ? "bg-panel/70 hover:bg-tint" : ""}`}
            >
              <span>{d}</span>
              <span className="flex flex-wrap justify-center gap-0.5 sm:justify-start">
                {l.slice(0, 4).map((i) => (
                  <span
                    key={i.id}
                    className={`h-2 w-2 rounded-full ${i.kind === "campaign" ? "bg-warning-solid" : "bg-primary"}`}
                  />
                ))}
              </span>
              {l.length > 0 && (
                <span className="hidden text-xs text-muted sm:block">
                  {l.length} item{l.length > 1 ? "s" : ""}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-4 flex gap-4 text-xs text-muted">
        {legend.map((l) => (
          <span key={l.label} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${l.kind === "campaign" ? "bg-warning-solid" : "bg-primary"}`} />
            {l.label}
          </span>
        ))}
      </p>
      <Drawer open={!!day} onClose={() => setDay(null)} title={day ? `${day} ${MONTHS[m]}` : ""}>
        <ul className="space-y-3">
          {(day ? on(day) : []).map((i) => (
            <li key={i.id}>
              <Link
                href={i.href}
                className="flex items-center justify-between gap-3 rounded-2xl bg-panel/60 p-3 no-underline"
              >
                <span>{i.label}</span>
                <Badge tone={i.tone}>{i.badge}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      </Drawer>
    </div>
  );
}
