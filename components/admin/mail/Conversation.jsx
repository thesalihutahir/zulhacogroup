"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { post } from "@/lib/api-client";
import Link from "@/components/ui/Link";
import { useRouter } from "@/lib/navigation";
import { Avatar, Button, Icon } from "@/components/ui/core";
import { DropdownMenu, Popover } from "@/components/ui/overlay";
import { useDialogs, useToast } from "@/components/ui/feedback";
import { heardHere, useLive } from "@/components/live/LiveUpdates";
import Answers from "./Answers";
import LaterMenu from "./LaterMenu";
import Message, { printMail } from "./Message";
import Writer from "./Writer";
import { Round, Tool } from "./parts";

const SAID = {
  done: "Moved to Done.",
  bin: "Moved to the bin.",
  spam: "Moved to spam.",
  snooze: "Hidden until then.",
  block: "Blocked. Their emails go to spam from now on.",
  inbox: "Back in the inbox.",
};
export const loadThread = async (box, id) => {
  const r = await fetch(`/api/admin/mail?${new URLSearchParams({ box, thread: id })}`);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "This email could not be opened. Try again.");
  return r.json();
};

/** One conversation: what can be done with it, who is answering, the customer, every message, the notes, and the answer.
 *  `pane`: beside the list; otherwise a page of its own. `place`: { n, of, prev, next } in the list. `onGone`: it left
 *  the list it was opened from. */
export default function Conversation({ t: first, senders, pane = false, place, back, onGone, onChange }) {
  const [t, setT] = useState(first),
    [writing, setWriting] = useState(first.draft ? { draft: first.draft } : null), // { draft?, all?, answer? }
    [busy, setBusy] = useState(false),
    [answers, setAnswers] = useState(false),
    toast = useToast(),
    dialogs = useDialogs(),
    router = useRouter(),
    form = useRef(null);
  const reload = useCallback(
    () =>
      loadThread(first.box.id, first.id)
        .then(setT)
        .catch(() => {}),
    [first.box.id, first.id]
  );
  useLive(({ what }) => {
    if (what.includes("mailboxes")) reload();
  });
  const act = (action, more) => post("/api/admin/mail", { action, box: t.box.id, id: t.id, ...more });
  // Opening it is reading it. Tried once for each new message.
  const read = useRef(null),
    newest = t.messages.at(-1)?.id;
  useEffect(() => {
    if (!t.unread || read.current === newest) return;
    read.current = newest;
    post("/api/admin/mail", { action: "read", box: t.box.id, id: t.id })
      .then(() => {
        heardHere(["inbox"]); // the number in the menu goes down at once
        onChange?.({ unread: false });
      })
      .catch(() => {});
  }, [t.unread, t.box.id, t.id, newest, onChange]);

  /** Does it, says so, and loads what changed. `leaves`: the conversation is no longer in this list. */
  const run = async (action, more, { leaves = false, say = SAID[action] } = {}) => {
    setBusy(true);
    try {
      await act(action, more);
      if (say) toast.success(say);
      heardHere(["inbox"]);
      if (leaves && onGone) onGone();
      else if (leaves) router.push(back);
      else await reload();
      router.refresh();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  };
  const go = (action, more) => run(action, more, { leaves: true });
  const block = async () => {
    if (
      await dialogs.confirm({
        title: `Block ${t.who.name || t.who.email}?`,
        message: "This and everything they send from now on goes to spam. You can undo it from there.",
        confirmLabel: "Block",
        danger: true,
      })
    )
      go("block");
  };
  const forward = async () => {
    setBusy(true);
    try {
      const r = await act("forward", { msg: t.messages.at(-1).id });
      router.push(`/admin/mail/new?draft=${r.draft}`);
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };
  const write = (how) => {
    setWriting(how);
    setTimeout(() => form.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const live = !["done", "bin", "spam"].includes(t.place),
    { to, cc } = t.reply;
  const star = () => {
    setT({ ...t, star: !t.star });
    onChange?.({ star: !t.star });
    act(t.star ? "unstar" : "star").catch((e) => toast.error(e.message));
  };
  const menu = [
    ...(cc.length ? [{ label: "Reply to all", icon: "reply-all", onClick: () => write({ all: true }) }] : []),
    ...(live
      ? []
      : [{ label: t.place === "spam" ? "Not spam" : "Move to inbox", icon: "tray", onClick: () => go("inbox") }]),
    { label: "Mark as not read", icon: "mail", onClick: () => go("unread") },
    { label: "Print", icon: "printer", onClick: () => printMail(t) },
    ...(t.place === "spam"
      ? []
      : [
          { divider: true },
          { label: "This is spam", icon: "spam", onClick: () => go("spam") },
          { label: "Block this sender", icon: "block", danger: true, onClick: block },
        ]),
  ];
  const snooze = (Shape) => (
    <LaterMenu
      title="Hide until"
      confirm="Hide it"
      onPick={(until) => go("snooze", { until })}
      trigger={({ toggle, open }) => (
        <Shape icon="snooze" label="Hide until later" aria-expanded={open} disabled={busy} onClick={toggle} />
      )}
    />
  );
  const more = (Shape) => (
    <DropdownMenu
      items={menu}
      trigger={({ toggle, open }) => (
        <Shape icon="dots" label="More" aria-haspopup="menu" aria-expanded={open} disabled={busy} onClick={toggle} />
      )}
    />
  );
  const finish = live
    ? { icon: "done", label: "Done", onClick: () => go("done") }
    : { icon: "tray", label: "Move to inbox", onClick: () => go("inbox") };
  const starred = { icon: "star", label: t.star ? "Remove the star" : "Star", onClick: star, "aria-pressed": t.star };
  const banners = (
    <>
      {t.until && (
        <p className="flex items-center gap-2.5 rounded-[16px] bg-tint px-4 py-3 text-[14px]">
          <Icon name="snooze" size={18} className="text-link" />
          Hidden until {t.until}
        </p>
      )}
      {t.company && <Helper t={t} busy={busy} run={run} />}
      {t.customer && <Customer c={t.customer} />}
    </>
  );
  return (
    <div
      className={pane ? "flex h-full min-h-0 flex-col overflow-hidden rounded-card bg-card shadow-sm" : "max-w-[860px]"}
    >
      {!pane && (
        <div className="page-head-row mb-4 flex items-center gap-2 lg:hidden print:hidden">
          <Link
            href={back}
            aria-label="Back"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-card text-fg shadow-sm"
          >
            <Icon name="left" size={20} />
          </Link>
          <span className="flex-1" />
          <Round {...starred} className={t.star ? "!text-warning-solid" : ""} />
          <Round {...finish} disabled={busy} />
          {t.place !== "bin" && <Round icon="trash" label="Delete" disabled={busy} onClick={() => go("bin")} />}
          {live && snooze(Round)}
          {more(Round)}
        </div>
      )}
      <div className={pane ? "contents" : "lg:overflow-hidden lg:rounded-card lg:bg-card lg:shadow-sm"}>
        <div
          className={`items-center gap-0.5 border-b border-line/60 px-3 py-2 ${pane ? "flex" : "hidden lg:flex"} print:hidden`}
        >
          {!pane && (
            <Link
              href={back}
              aria-label="Back"
              className="grid h-10 w-10 place-items-center rounded-full text-fg hover:bg-panel"
            >
              <Icon name="left" size={20} />
            </Link>
          )}
          <Tool {...finish} disabled={busy} />
          {t.place !== "bin" && <Tool icon="trash" label="Delete" disabled={busy} onClick={() => go("bin")} />}
          <Tool icon="mail" label="Mark as not read" disabled={busy} onClick={() => go("unread")} />
          {live && snooze(Tool)}
          <Tool {...starred} className={t.star ? "text-warning-solid" : ""} />
          {more(Tool)}
          <span className="flex-1" />
          {place && (
            <>
              <span className="mr-1 hidden text-[13px] tabular-nums text-muted 2xl:block">
                {place.n} of {place.of}
              </span>
              <Tool icon="up" label="Newer email" disabled={!place.prev} onClick={place.prev} />
              <Tool icon="down" label="Older email" disabled={!place.next} onClick={place.next} />
            </>
          )}
        </div>
        <div className={pane ? "min-h-0 flex-1 overflow-y-auto overscroll-contain" : ""}>
          <div className={`space-y-3 ${pane ? "px-5 pb-1 pt-5" : "mb-3 lg:mb-0 lg:px-5 lg:pb-1 lg:pt-5"}`}>
            <h1 className="break-words px-1 !text-[26px] !font-bold !leading-tight !tracking-[-0.03em] lg:px-0 lg:!text-[24px]">
              {t.subject}
            </h1>
            {banners}
          </div>
          <div className={pane ? "" : "space-y-3 lg:space-y-0"}>
            {t.messages.map((m, i) => (
              <div
                key={m.id}
                className={pane ? "" : "max-lg:overflow-hidden max-lg:rounded-card max-lg:bg-card max-lg:shadow-sm"}
              >
                <Message m={m} open={i >= t.messages.length - 2} />
              </div>
            ))}
          </div>
          {t.company && (
            <div className={pane ? "px-5 pb-5" : "pt-3 lg:px-5 lg:pb-5"}>
              <Notes t={t} run={run} />
            </div>
          )}
        </div>
        <div
          ref={form}
          className={
            writing
              ? `scroll-mt-4 ${pane ? "max-h-[70%] shrink-0 overflow-y-auto border-t border-line/60" : "pt-3 lg:border-t lg:border-line/60 lg:pt-0"}`
              : pane
                ? "shrink-0 border-t border-line/60 px-5 py-3"
                : "h-20 lg:h-auto lg:border-t lg:border-line/60 lg:px-5 lg:py-3"
          }
        >
          {writing ? (
            <Writer
              key={writing.draft?.id || (writing.all ? "all" : "one")}
              senders={senders.filter((s) => s.id === t.box.id)}
              box={t.box.id}
              thread={t.id}
              to={to.join(", ")}
              cc={writing.all ? cc.join(", ") : ""}
              draft={
                writing.draft || (writing.answer ? { ...BLANK, to: to.join(", "), html: writing.answer } : undefined)
              }
              onClose={() => {
                setWriting(null);
                reload();
              }}
            />
          ) : (
            <div
              className={
                pane
                  ? "flex flex-wrap gap-2"
                  : "flex gap-2 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:bg-canvas max-lg:px-4 max-lg:pb-[max(16px,env(safe-area-inset-bottom))] max-lg:pt-3 print:hidden"
              }
            >
              <Button
                icon="reply"
                size="sm"
                className={`!min-h-[44px] ${pane ? "" : "max-lg:flex-1"}`}
                onClick={() => write({})}
              >
                Reply
              </Button>
              <Button
                icon="forward"
                size="sm"
                variant="soft"
                className={`!min-h-[44px] ${pane ? "" : "max-lg:flex-1 max-lg:!bg-card max-lg:shadow-sm"}`}
                disabled={busy}
                onClick={forward}
              >
                Forward
              </Button>
              {t.company && (
                <>
                  <Button
                    icon="bolt"
                    size="sm"
                    variant="soft"
                    className={`!min-h-[44px] ${pane ? "" : "max-lg:!hidden"}`}
                    onClick={() => setAnswers(true)}
                  >
                    Ready answers
                  </Button>
                  {!pane && (
                    <Round icon="bolt" label="Ready answers" className="lg:hidden" onClick={() => setAnswers(true)} />
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
      <Answers
        open={answers}
        onClose={() => setAnswers(false)}
        onPick={(a) => {
          setAnswers(false);
          write({ answer: a.html });
        }}
      />
    </div>
  );
}
const BLANK = { cc: "", bcc: "", subject: "", files: [], when: "" };

/** Who is answering an email to a shared address. */
function Helper({ t, busy, run }) {
  const { open, helper } = t.company;
  if (t.place === "bin" || t.place === "spam") return null;
  const give = (uid, say) => run("assign", { uid }, { say });
  const choose = (
    <Popover
      align="end"
      sheetOnPhone
      sheetTitle="Who answers this?"
      className="w-[260px] p-1.5"
      trigger={({ toggle, open: on }) => (
        <button
          type="button"
          aria-label="Give it to someone"
          title="Give it to someone"
          aria-expanded={on}
          disabled={busy}
          onClick={toggle}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card text-fg"
        >
          <Icon name="person" size={19} />
        </button>
      )}
    >
      {({ close }) => (
        <ul className="grid gap-0.5">
          {t.helpers.map((h) => (
            <li key={h.uid}>
              <button
                type="button"
                className={`flex min-h-[48px] w-full items-center gap-3 rounded-[13px] px-2.5 text-left text-[15px] font-medium hover:bg-tint ${h.uid === helper?.uid ? "bg-tint" : ""}`}
                onClick={() => {
                  close();
                  give(h.uid, `${h.name} will answer this.`);
                }}
              >
                <Avatar name={h.name} size={32} />
                <span className="min-w-0 truncate">{h.name}</span>
              </button>
            </li>
          ))}
          {helper && (
            <li>
              <button
                type="button"
                className="min-h-[44px] w-full rounded-[13px] px-3.5 text-left text-[15px] text-muted hover:bg-tint"
                onClick={() => {
                  close();
                  give(null, "Nobody is answering this now.");
                }}
              >
                Nobody
              </button>
            </li>
          )}
        </ul>
      )}
    </Popover>
  );
  const tone = helper ? "bg-tint" : open ? "bg-warning-bg text-warning-fg" : "bg-tint";
  return (
    <div className={`flex items-center gap-2.5 rounded-[16px] py-2.5 pl-4 pr-2.5 text-[14px] ${tone}`}>
      <p className="min-w-0 flex-1 leading-snug">
        {helper ? (
          <b className="font-semibold">{helper.me ? "You are answering this" : `${helper.name} is answering this`}</b>
        ) : (
          <>
            <b className="block font-semibold">Nobody is answering this yet</b>Take it, or give it to someone.
          </>
        )}
      </p>
      {!helper?.me && (
        <button
          type="button"
          disabled={busy}
          onClick={() => give(undefined, "This one is yours.")}
          className="min-h-[40px] shrink-0 rounded-full bg-primary px-4 font-semibold text-on-primary active:scale-95"
        >
          Take it
        </button>
      )}
      {choose}
    </div>
  );
}

const Customer = ({ c }) => (
  <Link
    href={c.href}
    className="press flex items-center gap-3 rounded-[16px] bg-info-bg px-4 py-3 text-info-fg no-underline"
  >
    <Icon name={c.known ? "briefcase" : "user"} size={22} />
    <span className="min-w-0 flex-1 text-[14px] leading-snug">
      <b className="block break-words font-semibold">{c.title}</b>
      {c.say}
    </span>
    <span className="shrink-0 text-[14px] font-semibold">{c.action}</span>
  </Link>
);

/** What staff say to each other about it. The person who wrote never sees these. */
function Notes({ t, run }) {
  const [text, setText] = useState(""),
    [on, setOn] = useState(false),
    notes = t.company.notes;
  const add = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    await run("note", { text }, { say: "Note added." });
    setText("");
    setOn(false);
  };
  return (
    <section
      aria-label="Staff notes"
      className="rounded-[16px] border border-dashed border-line px-4 py-3 text-[14px] max-lg:bg-card"
    >
      <div className="flex items-center gap-2">
        <Icon name="note" size={17} className="text-link" />
        <h2 className="!text-[14px] !font-semibold">Staff notes</h2>
        <span className="min-w-0 flex-1 truncate text-muted">only we see these</span>
        {!on && (
          <button type="button" onClick={() => setOn(true)} className="-my-2 min-h-[44px] px-1 font-semibold text-link">
            Add
          </button>
        )}
      </div>
      {notes.map((n) => (
        <p key={n.id} className="mt-2 whitespace-pre-wrap break-words">
          <b className="font-semibold">{n.mine ? "You" : n.name}:</b> {n.text}{" "}
          <span className="text-[13px] text-muted" suppressHydrationWarning>
            {n.when}
          </span>
        </p>
      ))}
      {on && (
        <form onSubmit={add} className="mt-2 flex items-end gap-2">
          <textarea
            autoFocus
            rows={2}
            maxLength={2000}
            aria-label="Your note"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="input min-h-[60px] flex-1"
          />
          <Button type="submit" size="sm" className="!min-h-[44px]">
            Add
          </Button>
        </form>
      )}
    </section>
  );
}
