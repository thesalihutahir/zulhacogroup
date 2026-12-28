"use client";
import { useMemo, useState } from "react";
import Link from "@/components/ui/Link";
import { useRouter } from "@/lib/navigation";
import { Avatar, EmptyState, Icon } from "@/components/ui/core";
import { SearchInput } from "@/components/ui/forms";
import { Tabs } from "@/components/ui/nav";
import ConnectOwn from "./ConnectOwn";

const EMPTY = {
  inbox: ["No email waiting", "New email shows here as it arrives."],
  sent: ["Nothing sent yet", "Emails sent from here are kept in this list."],
  done: ["Nothing here yet", "Emails you have finished with move here."],
  bin: ["The bin is empty", "Emails stay in the bin for 30 days, then they are deleted."],
};

/** Conversations of one or all of the person's addresses, newest first. */
export default function MailList({ box, boxes, view, views, unread, items, claims, noOwn }) {
  const router = useRouter(),
    [q, setQ] = useState("");
  const go = (b, v) => {
    const p = new URLSearchParams({ ...(b !== "all" && { box: b }), ...(v !== "inbox" && { view: v }) }).toString();
    router.push(`/admin/mail${p ? `?${p}` : ""}`);
  };
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? items.filter((m) => `${m.who} ${m.email} ${m.subject} ${m.preview}`.toLowerCase().includes(t)) : items;
  }, [items, q]);
  if (!boxes.length)
    return (
      <EmptyState icon="mail" title="No address yet">
        None of the company’s addresses is yours to use. Ask the CEO.
      </EmptyState>
    );
  return (
    <div className="space-y-3.5">
      <ConnectOwn claims={claims} />
      {noOwn && (
        <p className="px-1 text-sm text-muted">
          You have no address of your own yet. The CEO can add one on your page under Settings, Staff.
        </p>
      )}
      {boxes.length > 1 && (
        <Tabs
          tabs={[
            { id: "all", label: "All", badge: unread },
            ...boxes.map((b) => ({ id: b.id, label: b.label, badge: b.unread })),
          ]}
          value={box}
          onChange={(b) => go(b, view)}
        />
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-1" role="group" aria-label="Which emails">
        {views.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={v.id === view}
            onClick={() => go(box, v.id)}
            className={`min-h-[44px] text-[15px] ${v.id === view ? "font-semibold text-fg" : "text-muted hover:text-fg"}`}
          >
            {v.label}
          </button>
        ))}
      </div>
      {items.length > 5 && (
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="Name, address or words"
          className="search-pill lg:max-w-md"
        />
      )}
      {shown.length ? (
        <ul
          aria-label="Emails"
          className="rows-in divide-y divide-line/60 overflow-hidden rounded-card bg-card px-1.5 py-1.5 shadow-sm"
        >
          {shown.map((m) => (
            <li key={`${m.box}/${m.id}`}>
              <Link
                href={m.href}
                className="press flex w-full items-start gap-3 rounded-row px-3 py-3 text-fg no-underline hover:bg-tint/60 active:bg-tint"
              >
                <Avatar name={m.who.replace(/^To /, "")} size={42} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-3">
                    <span
                      className={`min-w-0 flex-1 truncate text-[15px] leading-snug tracking-[-0.01em] ${m.unread ? "font-bold" : "font-medium"}`}
                    >
                      {m.who}
                    </span>
                    <span className="shrink-0 text-[13px] text-muted" suppressHydrationWarning>
                      {m.when}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span
                      className={`min-w-0 flex-1 truncate text-[14px] leading-snug ${m.unread ? "font-semibold" : ""}`}
                    >
                      {m.subject}
                    </span>
                    {m.files && <Icon name="clip" size={15} className="shrink-0 text-muted" label="Has files" />}
                    {m.unread && (
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-info-solid">
                        <span className="sr-only">Not read</span>
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-[13px] leading-snug text-muted">
                    {box === "all" && boxes.length > 1 && <span className="font-medium">{m.boxLabel} </span>}
                    {m.replied && view !== "sent" ? "You: " : ""}
                    {m.preview}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="mail" title={q ? "Nothing found" : EMPTY[view][0]}>
          {q ? "Try another name or word." : EMPTY[view][1]}
        </EmptyState>
      )}
    </div>
  );
}
