"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { post } from "@/lib/api-client";
import { useMediaQuery } from "@/lib/hooks";
import Link from "@/components/ui/Link";
import { useRouter } from "@/lib/navigation";
import PageHead from "@/components/shell/PageHead";
import { Avatar, Button, EmptyState, Icon, Spinner } from "@/components/ui/core";
import { DropdownMenu } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/feedback";
import { heardHere } from "@/components/live/LiveUpdates";
import Conversation, { loadThread } from "./Conversation";
import LaterMenu from "./LaterMenu";
import { MailSearch } from "./MailHome";
import { Num, Round, Tool, dayLabel, shortWhen } from "./parts";

const TITLE = { mine: "My Inbox", company: "Company Inbox", all: "All email" };
const ICON = {
  inbox: "tray",
  open: "hand",
  helping: "person",
  starred: "star",
  snoozed: "snooze",
  drafts: "draft",
  later: "later",
  sent: "send",
  done: "done",
  spam: "spam",
  bin: "trash",
};
const EMPTY = {
  inbox: ["No email waiting", "New email shows here as it arrives."],
  open: ["Everything is being answered", "Emails nobody has taken yet show here."],
  helping: ["Nothing for you to answer", "Emails you take, or are given, show here."],
  starred: ["No stars yet", "Star an email to find it here again."],
  snoozed: ["Nothing hidden", "Emails you hide until later wait here."],
  drafts: ["No drafts", "Emails you have not finished are kept here."],
  later: ["Nothing waiting to go", "Emails you send later wait here."],
  sent: ["Nothing sent yet", "Emails sent from here are kept in this list."],
  done: ["Nothing here yet", "Emails you have finished with move here."],
  spam: ["No spam", "Emails stay here for 30 days, then they are deleted."],
  bin: ["The bin is empty", "Emails stay in the bin for 30 days, then they are deleted."],
};
const FILTERS = [
  ["", "All"],
  ["unread", "Not read"],
  ["files", "With files"],
];
const keyOf = (m) => `${m.box}/${m.id}`;

/** My Inbox or Company Inbox: the folders, the list and, on a wide screen, the open email beside it. */
export default function MailApp({ data, scope, q = "", filter = "", opened, senders, address, now }) {
  const { box, boxes, view, views, counts, items: first, next } = data,
    wide = useMediaQuery("(min-width: 1280px)"),
    router = useRouter(),
    toast = useToast(),
    [going, start] = useTransition(),
    list = `${scope}|${box}|${view}|${q}|${filter}`;

  // Older pages, loaded while scrolling. They belong to one list.
  const [older, setOlder] = useState({ list, items: [], next }),
    [loading, setLoading] = useState(false),
    [picked, setPicked] = useState(null), // null: not choosing; otherwise a Set
    [changed, setChanged] = useState({}), // what was just done to a row, until the page's data catches up
    [t, setT] = useState(opened || null),
    [opening, setOpening] = useState(null),
    [finding, setFinding] = useState(scope === "all" || !!q);
  const mine = older.list === list;
  useEffect(() => {
    setPicked(null);
    setChanged({});
  }, [list]);
  const items = useMemo(() => {
    const have = new Set(first.map(keyOf));
    return [...first, ...(mine ? older.items.filter((m) => !have.has(keyOf(m))) : [])]
      .map((m) => ({ ...m, ...changed[keyOf(m)] }))
      .filter((m) => !m.gone);
  }, [first, older, mine, changed]);
  const from = mine && older.items.length ? older.next : next;

  const urlOf = (part) => {
    const v = { box, view, q, filter, ...part },
      p = new URLSearchParams();
    if (v.box !== "all") p.set("box", v.box);
    if (v.view !== "inbox") p.set("view", v.view);
    if (v.q) p.set("q", v.q);
    if (v.filter) p.set("filter", v.filter);
    return `/admin/mail/${scope}${p.size ? `?${p}` : ""}`;
  };
  const go = (part) => start(() => router.push(urlOf(part), { scroll: false }));

  const more = useCallback(async () => {
    if (!from || loading) return;
    setLoading(true);
    try {
      const r = await fetch(
          `/api/admin/mail?${new URLSearchParams({ scope, box, view, filter, before: String(from) })}`
        ),
        j = await r.json();
      if (r.ok) setOlder((o) => ({ list, items: [...(o.list === list ? o.items : []), ...j.items], next: j.next }));
    } catch {}
    setLoading(false);
  }, [from, loading, scope, box, view, filter, list]);
  const end = useRef(null);
  useEffect(() => {
    if (!from || !end.current) return;
    const see = new IntersectionObserver((e) => e[0].isIntersecting && more(), { rootMargin: "400px" });
    see.observe(end.current);
    return () => see.disconnect();
  }, [from, more]);

  // ---- the open email, beside the list ----
  const show = async (m) => {
    setOpening(keyOf(m));
    try {
      const c = await loadThread(m.box, m.id);
      setT(c);
      const u = new URL(window.location.href);
      u.searchParams.set("open", keyOf(m));
      window.history.replaceState(window.history.state, "", u);
    } catch (e) {
      toast.error(e.message);
    }
    setOpening(null);
  };
  const close = () => {
    setT(null);
    const u = new URL(window.location.href);
    u.searchParams.delete("open");
    window.history.replaceState(window.history.state, "", u);
  };
  const at = t ? items.findIndex((m) => m.id === t.id && m.box === t.box.id) : -1;
  const mark = (key, part) => setChanged((c) => ({ ...c, [key]: { ...c[key], ...part } }));
  const gone = () => {
    const after = items[at + 1] || items[at - 1];
    if (t) mark(`${t.box.id}/${t.id}`, { gone: true });
    if (after) show(after);
    else close();
  };
  const openKey = t && `${t.box.id}/${t.id}`;
  const note = useCallback((part) => openKey && mark(openKey, part), [openKey]);

  // ---- choosing several ----
  const pick = (m) => {
    const s = new Set(picked || []);
    if (s.has(keyOf(m))) s.delete(keyOf(m));
    else s.add(keyOf(m));
    setPicked(s.size || picked ? s : null);
  };
  const several = async (action, more = {}, stays = false) => {
    const chosen = items.filter((m) => picked.has(keyOf(m)));
    if (!chosen.length) return;
    try {
      const r = await post("/api/admin/mail", {
        action,
        ...more,
        items: chosen.map(({ box: b, id }) => ({ box: b, id })),
      });
      const part = stays
        ? { unread: { unread: true }, read: { unread: false }, star: { star: true } }[action]
        : { gone: true };
      for (const m of chosen) mark(keyOf(m), part);
      if (t && !stays && picked.has(openKey)) close();
      setPicked(null);
      toast.success(`${r.moved} ${r.moved === 1 ? "email" : "emails"} ${DID[action]}.`);
      heardHere(["inbox"]);
      router.refresh();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const choosing = (Shape) => (
    <>
      <Shape icon="done" label="Done" onClick={() => several("done")} />
      <Shape icon="mail" label="Mark as not read" onClick={() => several("unread", {}, true)} />
      <Shape icon="trash" label="Delete" onClick={() => several("bin")} />
      <LaterMenu
        title="Hide until"
        confirm="Hide them"
        align="end"
        onPick={(until) => several("snooze", { until })}
        trigger={({ toggle, open }) => (
          <Shape icon="snooze" label="Hide until later" aria-expanded={open} onClick={toggle} />
        )}
      />
      <DropdownMenu
        items={[
          { label: "Choose all in this list", icon: "check", onClick: () => setPicked(new Set(items.map(keyOf))) },
          { label: "Mark as read", icon: "opened", onClick: () => several("read", {}, true) },
          { label: "Star", icon: "star", onClick: () => several("star", {}, true) },
          { label: "Move to inbox", icon: "tray", onClick: () => several("inbox") },
          { label: "This is spam", icon: "spam", onClick: () => several("spam") },
        ]}
        trigger={({ toggle, open }) => <Shape icon="dots" label="More" aria-expanded={open} onClick={toggle} />}
      />
    </>
  );

  const written = view === "drafts" || view === "later",
    title = TITLE[scope],
    say = q
      ? ["Nothing found", "Try another name or word."]
      : filter
        ? ["Nothing here", "No email in this list fits."]
        : EMPTY[view];
  const search = (words) => go({ q: words, view: "inbox" });
  const place = scope === "all" ? "all email" : title;
  const newHref = `/admin/mail/new?${new URLSearchParams({ scope, ...(box !== "all" && { box }) })}`;
  let day = "";
  return (
    <div>
      {picked && !wide ? (
        <header className="mb-4 flex items-center gap-2 lg:hidden">
          <Round icon="cross" label="Stop choosing" onClick={() => setPicked(null)} />
          <b className="min-w-0 flex-1 truncate text-[20px] font-bold tracking-[-0.02em]">
            {picked.size}
            <span className="max-sm:sr-only"> chosen</span>
          </b>
          <span className="flex gap-2">{choosing(Round)}</span>
        </header>
      ) : null}
      <div className={picked && !wide ? "max-lg:hidden" : ""}>
        <PageHead
          title={title}
          sub={scope === "mine" ? address : scope === "company" ? "The addresses you can open" : "Both inboxes"}
          back="/admin/mail"
          backOnWide
          search={
            <MailSearch
              key={q}
              start={q}
              placeholder={`Search ${place}`}
              onSearch={search}
              className="hidden w-[260px] lg:block"
            />
          }
          action={
            <>
              <Button
                icon="find"
                size="sm"
                variant="soft"
                className="!bg-card shadow-sm lg:!hidden"
                onClick={() => setFinding(!finding)}
              >
                Search
              </Button>
              <DropdownMenu
                items={[
                  ...FILTERS.map(([id, label]) => ({
                    label,
                    icon: id === filter ? "tick" : { "": "mail", unread: "opened", files: "paperclip" }[id],
                    onClick: () => go({ filter: id }),
                  })),
                  { divider: true },
                  { label: "Choose several", icon: "done", onClick: () => setPicked(new Set()) },
                ]}
                trigger={({ toggle, open }) => (
                  <Button
                    icon="filter"
                    size="sm"
                    variant="soft"
                    className="!bg-card shadow-sm lg:!hidden"
                    aria-expanded={open}
                    onClick={toggle}
                  >
                    Show
                  </Button>
                )}
              />
              <Button href={newHref} icon="edit" size="sm" className="max-lg:!hidden">
                New email
              </Button>
            </>
          }
        />
        {finding && (
          <MailSearch
            key={`p${q}`}
            start={q}
            placeholder={`Search ${place}`}
            onSearch={search}
            className="mb-3.5 lg:hidden"
          />
        )}
      </div>
      {scope !== "mine" && boxes.length > 1 && (
        <Chips
          className="mb-3.5 lg:mb-4"
          label="Address"
          value={box}
          onChange={(id) => go({ box: id })}
          items={[
            { id: "all", label: "All", n: counts.inbox },
            ...boxes.map((b) => ({ id: b.id, label: b.own ? "My Inbox" : b.label, n: b.unread })),
          ]}
        />
      )}
      {scope !== "all" && (
        <Chips
          className="mb-3.5 lg:hidden"
          label="Folder"
          value={q ? "" : view}
          onChange={(id) => go({ view: id, q: "", filter: "" })}
          items={views.map((v) => ({ ...v, n: counts[v.id] || 0 }))}
        />
      )}
      <div
        className={`xl:flex xl:h-[calc(100dvh-138px)] xl:min-h-[520px] xl:gap-4 lg:flex lg:gap-4 ${scope === "company" ? "xl:!h-[calc(100dvh-196px)]" : ""}`}
      >
        {scope !== "all" && (
          <nav aria-label="Folders" className="hidden w-[172px] shrink-0 lg:block">
            <ul className="grid content-start gap-0.5">
              {views.map((v) => {
                const on = v.id === view && !q;
                return (
                  <li key={v.id}>
                    <button
                      type="button"
                      aria-current={on ? "true" : undefined}
                      onClick={() => go({ view: v.id, q: "", filter: "" })}
                      className={`flex h-11 w-full items-center gap-3 rounded-full px-4 text-left text-[15px] transition-colors ${on ? "bg-card font-semibold text-fg shadow-sm" : "text-muted hover:text-fg"}`}
                    >
                      <Icon name={ICON[v.id]} size={19} />
                      <span className="min-w-0 flex-1 truncate">{v.label}</span>
                      {counts[v.id] > 0 && (
                        <span className="text-[13px] font-semibold tabular-nums">
                          {counts[v.id] > 98 ? "99+" : counts[v.id]}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
        <section
          aria-label={q ? `Found for ${q}` : views.find((v) => v.id === view)?.label}
          aria-busy={going}
          className={`min-w-0 overflow-hidden rounded-card bg-card shadow-sm transition-opacity lg:flex-1 xl:flex xl:w-[352px] xl:flex-none xl:flex-col 2xl:w-[372px] ${going ? "opacity-60" : ""}`}
        >
          {!written && (
            <div className="hidden min-h-[57px] items-center gap-1 border-b border-line/60 px-3 py-2 text-[14px] lg:flex">
              {picked ? (
                <>
                  <Tool icon="cross" label="Stop choosing" onClick={() => setPicked(null)} />
                  <b className="min-w-0 flex-1 truncate font-semibold">{picked.size} chosen</b>
                  {choosing(Tool)}
                </>
              ) : (
                <>
                  {FILTERS.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={id === filter}
                      onClick={() => go({ filter: id })}
                      className={`min-h-[38px] rounded-full px-3 font-medium ${id === filter ? "bg-tint" : "text-muted hover:text-fg"}`}
                    >
                      {label}
                    </button>
                  ))}
                  <span className="flex-1" />
                  <button
                    type="button"
                    onClick={() => setPicked(new Set())}
                    className="min-h-[38px] px-2 font-semibold text-link"
                  >
                    Select
                  </button>
                </>
              )}
            </div>
          )}
          <div className="xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain">
            {items.length ? (
              <ul aria-label="Emails" className="px-1.5 py-1.5">
                {items.map((m) => {
                  const label = written || q || view === "snoozed" ? "" : dayLabel(m.at, now),
                    head = label && label !== day;
                  day = label || day;
                  return (
                    <li key={keyOf(m)}>
                      {head && <p className="px-3 pb-1.5 pt-3 text-[13px] font-semibold text-muted">{label}</p>}
                      <Row
                        m={m}
                        when={written || view === "snoozed" ? m.when : shortWhen(m.at, now)}
                        boxed={scope !== "mine" && (box === "all" || scope === "all")}
                        on={wide && (openKey === keyOf(m) || opening === keyOf(m))}
                        picked={picked?.has(keyOf(m))}
                        choosing={!!picked}
                        onPick={() => pick(m)}
                        onOpen={wide && !m.draft ? () => show(m) : null}
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon={ICON[view] || "mail"} title={say[0]} plain>
                {say[1]}
              </EmptyState>
            )}
            {from && !q && (
              <div ref={end} className="grid min-h-[52px] place-items-center text-muted">
                {loading && <Spinner />}
              </div>
            )}
          </div>
        </section>
        <div className="hidden min-w-0 flex-1 xl:block">
          {t ? (
            <Conversation
              key={openKey}
              t={t}
              senders={senders}
              pane
              place={
                at < 0
                  ? null
                  : {
                      n: at + 1,
                      of: from ? `${items.length}+` : items.length,
                      prev: at > 0 ? () => show(items[at - 1]) : null,
                      next: at < items.length - 1 ? () => show(items[at + 1]) : null,
                    }
              }
              back={urlOf({})}
              onGone={gone}
              onChange={note}
            />
          ) : (
            <div className="grid h-full place-items-center rounded-card bg-card/60 text-center text-muted">
              <p className="px-6 text-[15px]">
                <Icon name="mail" size={34} className="mx-auto mb-3 opacity-60" />
                {items.length ? "Choose an email to read it here." : ""}
              </p>
            </div>
          )}
        </div>
      </div>
      {!picked && (
        <Link
          href={newHref}
          className="press fixed bottom-[max(24px,env(safe-area-inset-bottom))] right-5 z-30 flex h-14 items-center gap-2.5 rounded-full bg-primary px-6 text-[16px] font-semibold text-on-primary no-underline shadow-lg lg:hidden"
        >
          <Icon name="edit" size={20} />
          New email
        </Link>
      )}
      <div className="h-16 lg:hidden" aria-hidden="true" />
    </div>
  );
}
const DID = {
  done: "moved to Done",
  bin: "moved to the bin",
  unread: "marked as not read",
  read: "marked as read",
  star: "starred",
  inbox: "moved to the inbox",
  spam: "moved to spam",
  snooze: "hidden until then",
};

function Chips({ items, value, onChange, label, className }) {
  const bar = useRef(null);
  useEffect(() => {
    const on = bar.current?.querySelector('[aria-pressed="true"]');
    if (on) bar.current.scrollLeft = on.offsetLeft - 60;
  }, [value]);
  return (
    <div
      ref={bar}
      role="group"
      aria-label={label}
      className={`no-scrollbar relative -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 ${className}`}
    >
      {items.map((x) => {
        const on = x.id === value;
        return (
          <button
            key={x.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(x.id)}
            className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-medium ${on ? "chip-on" : "bg-card"}`}
          >
            {x.label}
            {x.n > 0 && (
              <span
                className={`rounded-full px-1.5 text-xs font-semibold leading-5 tabular-nums ${on ? "chip-count" : "bg-panel"}`}
              >
                {x.n > 98 ? "99+" : x.n}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Row({ m, when, boxed, on, picked, choosing, onPick, onOpen }) {
  const name = m.who.replace(/^To /, "");
  return (
    <div
      className={`relative flex items-start gap-3 rounded-[16px] px-3 py-3 transition-colors ${picked ? "bg-info-bg" : on ? "bg-tint" : "hover:bg-tint/60 active:bg-tint"}`}
    >
      {m.draft ? (
        <Avatar name={name} size={40} />
      ) : (
        <button
          type="button"
          aria-label={picked ? `Do not choose the email from ${name}` : `Choose the email from ${name}`}
          aria-pressed={!!picked}
          onClick={onPick}
          className="group relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full after:absolute after:-inset-1"
        >
          {picked ? (
            <span className="grid h-10 w-10 place-items-center rounded-full bg-link text-card">
              <Icon name="tick" size={18} />
            </span>
          ) : (
            <Avatar name={name} size={40} />
          )}
        </button>
      )}
      <Link
        href={m.href}
        aria-current={on ? "true" : undefined}
        onClick={(e) => {
          if (choosing) {
            e.preventDefault();
            onPick();
          } else if (onOpen && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
            e.preventDefault();
            onOpen();
          }
        }}
        className="min-w-0 flex-1 text-fg no-underline after:absolute after:inset-0 after:rounded-[16px]"
      >
        <span className="flex items-baseline gap-2">
          <span className={`min-w-0 flex-1 truncate text-[15px] ${m.unread ? "font-bold" : "font-medium"}`}>
            {m.who}
          </span>
          <span className="shrink-0 text-[13px] text-muted" suppressHydrationWarning>
            {when}
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className={`min-w-0 flex-1 truncate text-[14px] ${m.unread ? "font-semibold" : ""}`}>{m.subject}</span>
          {m.files && <Icon name="paperclip" size={15} className="text-muted" label="Has files" />}
          {m.star && <Icon name="star" size={15} className="text-warning-solid" label="Starred" />}
          {m.unread && (
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-info-solid">
              <span className="sr-only">Not read</span>
            </span>
          )}
        </span>
        <span className={`block truncate text-[13px] ${m.problem ? "text-danger-fg" : "text-muted"}`}>
          {m.replied ? `${m.answered ? m.answered.split(" ")[0] : "You"}: ` : ""}
          {m.preview}
        </span>
        {(boxed || m.open || m.helper) && (
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] font-medium">
            {boxed && <span className="rounded-full bg-panel px-2.5 py-0.5">{m.boxLabel}</span>}
            {m.answered ? (
              <span className="inline-flex items-center gap-1.5 text-success-fg">
                <Icon name="tick" size={13} />
                Answered by {m.answered.split(" ")[0]}
              </span>
            ) : m.helper ? (
              <span className="inline-flex items-center gap-1.5 text-link">
                <Icon name="person" size={15} />
                {m.helper.me ? "You are on it" : `${m.helper.name.split(" ")[0]} is on it`}
              </span>
            ) : (
              m.open && (
                <span className="inline-flex items-center gap-1.5 text-warning-fg">
                  <i className="h-[7px] w-[7px] rounded-full bg-current" />
                  Unanswered
                </span>
              )
            )}
          </span>
        )}
      </Link>
    </div>
  );
}
