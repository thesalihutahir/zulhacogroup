"use client";
import Link from "next/link";
import { useState } from "react";
import { Badge, Icon } from "@/components/ui/core";
import { DropdownMenu } from "@/components/ui/overlay";

/** Kanban board. Drag a card to another column (desktop) or use its Move menu (phones, keyboards). */
export default function Board({ columns, items, onMove, cardClick }) {
  const [drag, setDrag] = useState(null),
    [over, setOver] = useState(null);
  return (
    <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
      {columns.map((c) => {
        const list = items.filter((i) => i.col === c.id);
        return (
          <section
            key={c.id}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(c.id);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const it = items.find((i) => i.id === drag);
              if (it && it.col !== c.id) onMove(it, c.id);
              setDrag(null);
            }}
            className={`w-[260px] shrink-0 rounded-3xl p-3 transition sm:w-[280px] ${over === c.id ? "bg-tint ring-2 ring-primary" : "bg-panel/60"}`}
            aria-label={c.label}
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <p className="text-sm">{c.label}</p>
              <span className="rounded-full bg-card px-2 text-xs text-muted">{list.length}</span>
            </div>
            <ul className="space-y-2">
              {list.map((i) => (
                <li
                  key={i.id}
                  draggable
                  onDragStart={() => setDrag(i.id)}
                  onDragEnd={() => {
                    setDrag(null);
                    setOver(null);
                  }}
                  className={`cursor-grab rounded-row bg-card p-3 shadow-sm ring-1 ring-line transition active:cursor-grabbing ${drag === i.id ? "opacity-50" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    {cardClick ? (
                      <button type="button" onClick={() => cardClick(i)} className="min-w-0 text-left">
                        <p className="truncate text-sm">{i.title}</p>
                        <p className="truncate text-xs text-muted">{i.subtitle}</p>
                      </button>
                    ) : (
                      <Link href={i.href} className="min-w-0 no-underline">
                        <p className="truncate text-sm">{i.title}</p>
                        <p className="truncate text-xs text-muted">{i.subtitle}</p>
                      </Link>
                    )}
                    <DropdownMenu
                      trigger={({ toggle }) => (
                        <button
                          type="button"
                          onClick={toggle}
                          aria-label={`Move ${i.title}`}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-panel"
                        >
                          <Icon name="more" size={18} />
                        </button>
                      )}
                      items={[
                        ...(cardClick ? [] : [{ label: "Open", icon: "eye", href: i.href }, { divider: true }]),
                        ...columns
                          .filter((x) => x.id !== c.id)
                          .map((x) => ({ label: `Move to ${x.label}`, onClick: () => onMove(i, x.id) })),
                      ]}
                    />
                  </div>
                  {i.badge && (
                    <div className="mt-2">
                      <Badge tone={i.badge.tone}>{i.badge.text}</Badge>
                    </div>
                  )}
                </li>
              ))}
              {!list.length && (
                <li className="rounded-2xl border border-dashed border-line p-4 text-center text-xs text-muted">
                  Empty
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
