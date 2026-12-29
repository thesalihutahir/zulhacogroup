"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { post } from "@/lib/api-client";
import { put, readPicture } from "@/lib/chat-upload";
import { useRouter } from "@/lib/navigation";
import { readAddresses } from "@/lib/core/mailboxes.js";
import { Button, Icon, IconButton } from "@/components/ui/core";
import { Popover, Modal } from "@/components/ui/overlay";
import { useDialogs, useToast } from "@/components/ui/feedback";
import { heardHere } from "@/components/live/LiveUpdates";
import AddressField, { splitTo } from "./AddressField";
import Answers from "./Answers";
import Editor from "./Editor";
import LaterMenu from "./LaterMenu";
import { Design } from "./Message";
import { sendSoon } from "./Outgoing";
import { Tool, sizeOf } from "./parts";

const MOST = 15 * 1048576,
  MANY = 10,
  PICTURE = /^image\/(png|jpeg|webp|gif)$/;
const plain = (html) => String(html || "").replace(/<(?!img)[^>]+>|&nbsp;/g, "");
const clock = () =>
  new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });

/** Writing an email: a new one, or an answer in a conversation (`thread`). It is kept as a draft while it is written, so
 *  it can be finished on another device. `draft`: one kept before (lib/mail-send.js's loadDraft). */
export default function Writer({
  senders,
  box: startBox,
  thread,
  to = "",
  cc = "",
  draft,
  onClose,
  home = "/admin/mail",
}) {
  const router = useRouter(),
    toast = useToast(),
    dialogs = useDialogs();
  const first = senders.find((b) => b.id === (draft?.box || startBox)) || senders[0];
  const [f, setF] = useState({
      box: first.id,
      to: splitTo(draft ? draft.to : to),
      cc: splitTo(draft ? draft.cc : cc),
      bcc: splitTo(draft?.bcc),
      subject: draft?.subject || "",
    }),
    [files, setFiles] = useState(() => (draft?.files || []).map((x) => ({ ...x, done: 1, saved: true }))),
    [copies, setCopies] = useState(!!(f.cc.length || f.bcc.length)),
    [saved, setSaved] = useState(draft?.id ? `Saved in Drafts ${draft.when}` : ""),
    [busy, setBusy] = useState(false),
    [look, setLook] = useState(null),
    [answers, setAnswers] = useState(false);
  const editor = useRef(null),
    pick = useRef(null),
    pickPicture = useRef(null),
    id = useRef(draft?.id || null),
    now = useRef(null), // what is on the screen, for saving
    dirty = useRef(false),
    timer = useRef(null),
    saving = useRef(Promise.resolve()),
    over = useRef(false);
  now.current = { f, files };
  const sender = senders.find((b) => b.id === f.box) || first,
    views = useMemo(() => Object.fromEntries((draft?.files || []).map((x) => [x.key, x.view])), [draft]);

  const payload = () => {
    const { f: v, files: l } = now.current;
    return {
      draft: id.current || undefined,
      box: v.box,
      thread,
      to: v.to.join(", "),
      cc: v.cc.join(", "),
      bcc: v.bcc.join(", "),
      subject: v.subject,
      html: editor.current.html(),
      files: l.filter((x) => x.saved || x.receipt).map(({ key, receipt }) => ({ key, receipt })),
    };
  };
  const worth = (p) =>
    !!(id.current || plain(p.html).trim() || p.files.length || (!thread && (p.subject.trim() || p.to)));
  /** One save at a time, each with what is on the screen when its turn comes. Throws when it could not. */
  const save = () => {
    clearTimeout(timer.current);
    const next = saving.current
      .catch(() => {})
      .then(async () => {
        if (!editor.current || over.current) return;
        const p = payload();
        if (!worth(p)) return;
        dirty.current = false;
        try {
          const r = await post("/api/admin/mail/draft", p);
          id.current = r.draft.id;
          setFiles((l) => l.map((x) => (r.draft.files.some((y) => y.key === x.key) ? { ...x, saved: true } : x)));
          setSaved(`Saved in Drafts ${clock()}`);
        } catch (e) {
          dirty.current = true;
          setSaved(e.noAnswer ? "Not saved yet: no connection" : e.message);
          throw e;
        }
      });
    saving.current = next;
    return next;
  };
  const latest = useRef(save);
  latest.current = save;
  const typed = () => {
    dirty.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => latest.current().catch(() => {}), 2500);
  };
  const change = (part) => {
    setF((v) => ({ ...v, ...part }));
    typed();
  };
  // Leaving the page keeps the last words too.
  useEffect(() => {
    const leave = () => {
      if (!dirty.current || !editor.current || over.current) return;
      const p = payload();
      if (!worth(p)) return;
      dirty.current = false;
      fetch("/api/admin/mail/draft", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p),
      }).catch(() => {});
    };
    window.addEventListener("pagehide", leave);
    const t = timer;
    return () => {
      window.removeEventListener("pagehide", leave);
      clearTimeout(t.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Going to another page of the admin: the text is still there for one more moment.
  useEffect(() => {
    const link = (e) => {
      if (dirty.current && e.target.closest?.("a[href]")) latest.current().catch(() => {});
    };
    document.addEventListener("click", link, true);
    return () => document.removeEventListener("click", link, true);
  }, []);

  const update = (key, part) => setFiles((l) => l.map((x) => (x.key === key ? { ...x, ...part } : x)));
  const drop = (key) => {
    setFiles((l) => l.filter((x) => x.key !== key));
    typed();
  };
  /** `inside`: pictures go into the words, where the cursor is. */
  const add = async (list, inside = false) => {
    let total = now.current.files.reduce((n, x) => n + x.size, 0),
      many = now.current.files.length;
    for (let file of list) {
      const within = inside && PICTURE.test(file.type),
        name = file.name || "file";
      // A photo from a phone is far larger than an email needs.
      if (within) {
        const { small } = await readPicture(file);
        if (small) file = small;
      }
      if (many >= MANY) return toast.info(`Up to ${MANY} files in one email.`);
      if (total + file.size > MOST) {
        toast.error(`${name} does not fit. The files in one email can be up to 15 MB together.`);
        continue;
      }
      many++;
      total += file.size;
      let key = null;
      try {
        const s = await post("/api/admin/mail/upload", { name, size: file.size, contentType: file.type });
        key = s.key;
        setFiles((l) => [...l, { key, name, size: file.size, done: 0, inside: within }]);
        if (within) editor.current?.picture(key, URL.createObjectURL(file));
        await put(s.url, file, s.contentType, (done) => update(key, { done }));
        update(key, { receipt: s.receipt, done: 1 });
        typed();
      } catch (e) {
        toast.error(`${name}: ${e.message}`);
        if (key) drop(key);
        if (within && key) editor.current?.dropPicture(key);
      }
    }
  };
  const uploading = files.some((x) => !x.receipt && !x.saved);
  const check = () => {
    const wrong = [...f.to, ...f.cc, ...f.bcc].flatMap((x) => readAddresses(x).bad)[0];
    if (uploading) return "Wait for the files to finish.";
    if (wrong) return `This address does not look right: ${wrong}`;
    if (!f.to.length) return "Add who it is for.";
    if (!thread && !f.subject.trim()) return "Add a subject.";
    if (!plain(editor.current.html()).trim() && !files.length && !draft?.forwards) return "Write a message first.";
    return null;
  };
  /** Sends it in ten seconds, or at the time chosen. */
  const send = async (at) => {
    const wrong = check();
    if (wrong) return toast.error(wrong);
    setBusy(true);
    try {
      await save();
      const r = await post("/api/admin/mail", { action: "queue", draft: id.current, at });
      over.current = true;
      if (at) toast.success(`It will be sent ${r.when}.`);
      else {
        const who = f.to[0].replace(/\s*<.*$/, "");
        sendSoon({
          draft: id.current,
          to: f.to.length > 1 ? `${who} and ${f.to.length - 1} more` : who,
          thread,
          box: f.box,
          at: Date.now() + 9000, // the server counts to ten from a moment ago
        });
      }
      heardHere(["mailboxes"]);
      if (onClose) onClose();
      else router.push(home);
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };
  const discard = async () => {
    const p = payload();
    if (
      worth(p) &&
      !(await dialogs.confirm({
        title: "Delete this draft?",
        message: "What you wrote will be lost.",
        confirmLabel: "Delete",
        danger: true,
      }))
    )
      return;
    clearTimeout(timer.current);
    over.current = true;
    await saving.current.catch(() => {});
    if (id.current) await post("/api/admin/mail", { action: "drop", draft: id.current }).catch(() => {});
    if (onClose) onClose();
    else router.push(home);
    router.refresh();
  };
  const show = async () => {
    try {
      await save();
      if (!id.current) return toast.info("Write something first.");
      setLook(await post("/api/admin/mail", { action: "preview", draft: id.current }));
    } catch (e) {
      toast.error(e.message);
    }
  };
  const sendButton = (
    <span className="inline-flex h-11 shrink-0 items-stretch overflow-hidden rounded-full bg-primary font-semibold text-on-primary">
      <button
        type="button"
        disabled={busy}
        onClick={() => send()}
        className="flex items-center gap-2 pl-5 pr-3 text-[15px] transition hover:bg-primary-hover disabled:opacity-60"
      >
        <Icon name="send" size={18} />
        Send
      </button>
      <LaterMenu
        title="Send later"
        confirm="Send then"
        onPick={send}
        trigger={({ toggle, open }) => (
          <button
            type="button"
            disabled={busy}
            aria-label="Send later"
            title="Send later"
            aria-expanded={open}
            onClick={toggle}
            className="grid h-11 w-11 place-items-center transition hover:bg-primary-hover disabled:opacity-60"
          >
            <span className="grid h-6 w-full place-items-center border-l border-on-primary/30 pr-1">
              <Icon name="down" size={14} />
            </span>
          </button>
        )}
      />
    </span>
  );
  const row = "flex min-h-[56px] items-center gap-3 border-b border-line/60 px-5 py-2 text-[15px]";
  const outside = files.filter((x) => !x.inside);
  return (
    <section aria-label={thread ? "Your answer" : "New email"} className="rounded-card bg-card shadow-sm">
      {draft?.problem && (
        <p role="alert" className="m-3 rounded-row bg-danger-bg px-4 py-3 text-sm text-danger-fg">
          This was not sent. {draft.problem}
        </p>
      )}
      <div className="flex items-center gap-3 border-b border-line/60 px-3 py-2.5 sm:hidden">
        <IconButton icon="trash" label="Delete this draft" onClick={discard} disabled={busy} />
        <span className="min-w-0 flex-1 truncate text-center text-[13px] text-muted">{saved}</span>
        {sendButton}
      </div>
      {!thread && (
        <div className={row}>
          <span className="w-[72px] shrink-0 text-muted">From</span>
          {senders.length > 1 ? (
            <div className="min-w-0 flex-1">
              <Popover
                sheetOnPhone
                sheetTitle="Send from"
                className="p-1.5"
                trigger={({ toggle, open }) => (
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={toggle}
                    className="flex min-h-[40px] max-w-full items-center gap-2 text-left font-medium"
                  >
                    <span className="min-w-0 truncate">{sender.address}</span>
                    <Icon name="down" size={14} className="text-muted" />
                  </button>
                )}
              >
                {({ close }) => (
                  <ul className="grid gap-0.5">
                    {senders.map((b) => (
                      <li key={b.id}>
                        <button
                          type="button"
                          aria-pressed={b.id === f.box}
                          onClick={() => {
                            change({ box: b.id });
                            close();
                          }}
                          className={`flex min-h-[48px] w-full flex-col justify-center rounded-[13px] px-3.5 text-left leading-tight hover:bg-tint ${b.id === f.box ? "bg-tint" : ""}`}
                        >
                          <span className="text-[15px] font-medium">{b.address}</span>
                          <span className="text-[13px] text-muted">{b.card.name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Popover>
            </div>
          ) : (
            <span className="min-w-0 truncate font-medium">{sender.address}</span>
          )}
        </div>
      )}
      <AddressField
        label="To"
        value={f.to}
        onChange={(v) => change({ to: v })}
        autoFocus={!thread && !f.to.length}
        after={
          !copies && (
            <button
              type="button"
              onClick={() => setCopies(true)}
              className="min-h-[36px] shrink-0 text-[14px] font-semibold text-link"
            >
              Copies
            </button>
          )
        }
      />
      {copies && (
        <>
          <AddressField label="Copy to" value={f.cc} onChange={(v) => change({ cc: v })} />
          <AddressField label="Hidden" value={f.bcc} onChange={(v) => change({ bcc: v })} />
        </>
      )}
      {!thread && (
        <label className={row}>
          <span className="w-[72px] shrink-0 text-muted">Subject</span>
          <input
            value={f.subject}
            maxLength={300}
            onChange={(e) => change({ subject: e.target.value })}
            className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none sm:text-[15px]"
          />
        </label>
      )}
      <Editor
        ref={editor}
        start={draft?.html}
        views={views}
        label="Your email"
        minHeight={thread ? 130 : 190}
        onType={typed}
        onFiles={add}
        onSend={() => send()}
        tools={(marks) => (
          <>
            <div className="space-y-4 px-5 pb-5">
              <div className="flex items-center gap-3.5 rounded-[16px] border border-line p-3">
                <img
                  src={`/brand/email/${sender.division}-mark.png`}
                  alt=""
                  width={64}
                  height={64}
                  className="h-16 w-16 shrink-0 rounded-[12px]"
                />
                <p className="min-w-0 text-[13px] leading-snug text-muted">
                  <b className="block truncate text-[15px] font-bold text-fg">{sender.card.name}</b>
                  {sender.card.role}
                  <span className="block truncate font-semibold text-link">{sender.card.email}</span>
                </p>
              </div>
              {draft?.forwards && (
                <p className="flex items-center gap-2.5 rounded-[14px] bg-tint px-3.5 py-2.5 text-[14px]">
                  <Icon name="forward" size={18} className="text-link" />
                  <span className="min-w-0 truncate">
                    <b className="font-semibold">{draft.forwards.from}</b>, {draft.forwards.at}, goes with it underneath
                  </span>
                </p>
              )}
              {outside.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {outside.map((x) => (
                    <li
                      key={x.key}
                      className="flex max-w-full items-center gap-2.5 rounded-[14px] bg-tint py-1 pl-3.5 pr-1 text-[14px]"
                    >
                      <Icon name={/\.pdf$/i.test(x.name) ? "pdf" : "file"} size={19} className="text-link" />
                      <span className="min-w-0 truncate font-medium">{x.name}</span>
                      <span className="shrink-0 tabular-nums text-muted">
                        {x.done >= 1 ? sizeOf(x.size) : `${Math.round(x.done * 100)}%`}
                      </span>
                      <Tool icon="cross" size={36} label={`Remove ${x.name}`} onClick={() => drop(x.key)} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="sticky bottom-0 z-10 flex items-center rounded-b-card border-t border-line/60 bg-card px-2 py-2 max-sm:justify-between sm:gap-1 sm:px-4 sm:py-3">
              <span className="mr-2 hidden sm:block">{sendButton}</span>
              {marks}
              <Tool icon="image" label="Picture" onClick={() => pickPicture.current.click()} />
              <Tool icon="paperclip" label="Attach files" onClick={() => pick.current.click()} />
              <Tool icon="bolt" label="Ready answers" onClick={() => setAnswers(true)} />
              <span className="hidden flex-1 sm:block" />
              <span className="mr-1 hidden truncate text-[13px] text-muted lg:block">{saved}</span>
              <Tool icon="eye" label="See how it looks" onClick={show} className="hidden sm:grid" />
              <Tool
                icon="trash"
                label="Delete this draft"
                onClick={discard}
                disabled={busy}
                className="hidden sm:grid"
              />
            </div>
          </>
        )}
      />
      <button
        type="button"
        onClick={show}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 border-t border-line/60 text-[14px] font-semibold text-link sm:hidden"
      >
        <Icon name="eye" size={18} />
        See how it looks
      </button>
      {[
        [pick, undefined, false],
        [pickPicture, "image/png,image/jpeg,image/webp,image/gif", true],
      ].map(([ref, accept, inside]) => (
        <input
          key={String(inside)}
          ref={ref}
          type="file"
          accept={accept}
          multiple
          hidden
          onChange={(e) => {
            add([...e.target.files], inside);
            e.target.value = "";
          }}
        />
      ))}
      <Look v={look} onClose={() => setLook(null)} />
      <Answers
        open={answers}
        onClose={() => setAnswers(false)}
        current={() => editor.current.html().replace(/<img[^>]*>/g, "")}
        onPick={(a) => {
          setAnswers(false);
          setTimeout(() => editor.current?.insert(a.html), 50); // after the window has given the keyboard back
        }}
      />
    </section>
  );
}

/** The email as it will arrive, on a light or a dark screen. */
function Look({ v, onClose }) {
  const [dark, setDark] = useState(false);
  const doc =
    v &&
    v.head +
      (dark
        ? `<style>body{background:#1c1c1c!important;color:#fff}</style>${v.html.replace(/prefers-color-scheme\s*:\s*dark/gi, "min-width:1px")}`
        : v.html.replace(/prefers-color-scheme\s*:\s*dark/gi, "prefers-color-scheme:none"));
  return (
    <Modal open={!!v} onClose={onClose} title="How it looks" size="lg">
      {v && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 text-[14px] leading-snug">
              <b className="block truncate font-semibold">{v.subject}</b>
              <span className="block truncate text-muted">{v.from}</span>
            </p>
            <Button size="sm" variant="soft" icon={dark ? "sun" : "moon"} onClick={() => setDark(!dark)}>
              {dark ? "Light" : "Dark"}
            </Button>
          </div>
          <Design doc={doc} className="block w-full overflow-hidden rounded-[18px] border border-line bg-white" />
        </div>
      )}
    </Modal>
  );
}
