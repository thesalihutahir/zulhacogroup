"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { post } from "@/lib/api-client";
import { connect } from "@/lib/live-client";
import { uploadToChat } from "@/lib/chat-upload";
import { ALLOWED_EXT, MAX_FILE_BYTES, MAX_FILES } from "@/lib/constants";
import { play } from "@/lib/sound";
import { Icon, Spinner } from "@/components/ui/core";
import { useToast } from "@/components/ui/feedback";
import Lightbox from "@/components/site/Lightbox";
import { useIsoLayoutEffect } from "@/lib/hooks";

const cx = (...a) => a.filter(Boolean).join(" ");
const EXT = [...ALLOWED_EXT, "webp"];
const ACCEPT = ["image/png", "image/jpeg", "image/webp", ...EXT.map((e) => `.${e}`)].join(",");
const LAGOS = { timeZone: "Africa/Lagos" };
const clock = (ms) => new Date(ms).toLocaleTimeString("en-US", { ...LAGOS, hour: "numeric", minute: "2-digit" });
const dayOf = (ms) => new Date(ms).toLocaleDateString("en-CA", LAGOS);
function dayName(ms) {
  const d = dayOf(ms);
  if (d === dayOf(Date.now())) return "Today";
  if (d === dayOf(Date.now() - 864e5)) return "Yesterday";
  const year = d.slice(0, 4) === dayOf(Date.now()).slice(0, 4) ? {} : { year: "numeric" };
  return new Date(ms).toLocaleDateString("en-GB", {
    ...LAGOS,
    weekday: "short",
    day: "numeric",
    month: "short",
    ...year,
  });
}
const sizeOf = (n) =>
  n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n ? `${Math.max(1, Math.round(n / 1024))} KB` : "";
const sendingText = (m) => {
  const size = m.picked.reduce((n, p) => n + p.file.size, 0),
    done = m.picked.reduce((n, p) => n + p.file.size * (p.done || 0), 0);
  return size > 1048576 && done < size ? `Sending ${Math.round((done / size) * 100)}%` : "Sending";
};
const newId = () => crypto.randomUUID();

/** A message's pictures: one shows at its own shape, several as a grid. A tap opens them full screen. */
function Pictures({ files, src, onOpen }) {
  const one = files.length === 1;
  return (
    <div className={cx("grid gap-1", !one && "grid-cols-2")}>
      {files.map((f, i) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onOpen(f)}
          aria-label={`Open ${f.name}`}
          style={one ? { aspectRatio: f.w && f.h ? Math.min(2, Math.max(0.7, f.w / f.h)) : 4 / 3 } : undefined}
          className={cx(
            "relative block overflow-hidden rounded-[14px] bg-tint",
            one ? "w-full" : "aspect-square w-full",
            files.length === 3 && i === 0 && "col-span-2 !aspect-[2/1]"
          )}
        >
          <img src={src(f)} alt={f.name} className="absolute inset-0 h-full w-full object-cover" />
        </button>
      ))}
    </div>
  );
}

/** A document: opens when it is safe to, and says so when it is not. */
function Doc({ f, href, mine }) {
  const ok = f.status === "clean" && href;
  const note = ok
    ? [sizeOf(f.size), f.unscanned && "Not virus-scanned"].filter(Boolean).join(", ")
    : { sending: "Sending", pending: "Being checked, please wait", clean: sizeOf(f.size) }[f.status] ||
      "Blocked. This file is not safe to open";
  const inner = (
    <>
      <span
        className={cx(
          "grid h-10 w-10 shrink-0 place-items-center rounded-[13px]",
          mine ? "bg-on-primary/15" : "bg-card"
        )}
      >
        <Icon name="file" size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{f.name}</span>
        <span className={cx("block text-xs", mine ? "text-on-primary/80" : "text-muted")}>{note}</span>
      </span>
      {ok && <Icon name="download" size={18} />}
    </>
  );
  const cls = "flex min-h-[52px] w-full items-center gap-3 px-1.5 text-left text-inherit no-underline";
  return ok ? (
    <a href={href} download={f.name} className={cls}>
      {inner}
    </a>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

function Bubble({ m, mine, first, last, src, onOpen, onRetry, showName }) {
  const shown = m.files.filter((f) => f.picture && f.status !== "gone" && (f.url || f.status === "clean")),
    docs = m.files.filter((f) => !shown.includes(f) && f.status !== "gone"),
    state = m.failed ? "failed" : m.sending ? "sending" : "";
  return (
    <li className={cx("flex flex-col", mine ? "items-end" : "items-start", first ? "mt-4 first:mt-0" : "mt-1")}>
      {first && showName && (
        <p className="mb-1 px-1 text-xs font-medium text-muted">
          {m.by}
          {m.internal && <span className="text-warning-fg"> (team only)</span>}
        </p>
      )}
      <div
        className={cx(
          "max-w-[86%] space-y-1 rounded-[20px] p-1 transition-opacity duration-200",
          m.files.length > 0 && "w-[17.5rem]",
          m.internal ? "bg-warning-bg text-warning-fg" : mine ? "bg-primary text-on-primary" : "bg-panel text-fg",
          last && (mine ? "rounded-br-md" : "rounded-bl-md"),
          state === "sending" && "opacity-70"
        )}
      >
        {shown.length > 0 && <Pictures files={shown} src={src} onOpen={onOpen} />}
        {docs.map((f) => (
          <Doc key={f.id} f={f} mine={mine && !m.internal} href={f.url || src(f, true)} />
        ))}
        {m.text && <p className="whitespace-pre-wrap break-words px-3 py-1.5 leading-normal">{m.text}</p>}
      </div>
      {state === "failed" ? (
        <button
          type="button"
          onClick={() => onRetry(m)}
          className="flex min-h-[44px] items-center gap-1.5 px-1 text-xs font-medium text-danger-fg"
        >
          <Icon name="refresh" size={14} />
          Not sent. Tap to try again
        </button>
      ) : (
        last && <p className="mt-1 px-1 text-xs text-muted">{state === "sending" ? sendingText(m) : clock(m.at)}</p>
      )}
    </li>
  );
}

const Typing = ({ name }) => (
  <li className="mt-4 flex flex-col items-start">
    <span className="flex items-center gap-1 rounded-[20px] rounded-bl-md bg-panel px-4 py-3.5" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="typing-dot h-1.5 w-1.5 rounded-full bg-muted"
          style={{ animationDelay: `${i * 160}ms` }}
        />
      ))}
    </span>
    <span className="mt-1 px-1 text-xs text-muted">{name} is typing</span>
  </li>
);

/**
 * One job's chat, live. Staff: job={{ id }}. Customers: job={{ ref, k }}. `initial`: the messages drawn by the server
 * (shapeChat in lib/chat.js). `height`: classes that size it; the message list scrolls inside.
 */
export default function Chat({
  job,
  initial = [],
  canSend = true,
  height = "min-h-[20rem] max-h-[min(38rem,72dvh)]",
  className = "",
}) {
  const { id, ref: refCode, k } = job,
    side = id ? "staff" : "customer";
  const toast = useToast();
  const where = useMemo(() => (id ? { id } : { ref: refCode, k }), [id, refCode, k]);
  const [got, setGot] = useState(initial),
    [mine, setMine] = useState([]), // sent from here and not yet confirmed
    [text, setText] = useState(""),
    [picked, setPicked] = useState([]),
    [teamOnly, setTeamOnly] = useState(false),
    [typing, setTyping] = useState({}),
    [open, setOpen] = useState(null),
    [below, setBelow] = useState(false),
    [drag, setDrag] = useState(false);
  const box = useRef(null),
    input = useRef(null),
    chooser = useRef(null),
    line = useRef(null),
    stick = useRef(true),
    seen = useRef(new Set(initial.map((m) => m.id))),
    order = useRef(0);

  // ---- messages ----
  const show = useCallback(
    (list) => {
      const fresh = list.filter((m) => !seen.current.has(m.id));
      fresh.forEach((m) => seen.current.add(m.id));
      if (fresh.some((m) => m.side !== side)) {
        play("message", { voice: side === "staff" ? "admin" : "site" });
        setTyping({});
        if (!stick.current) setBelow(true);
      }
      setGot(list);
      setMine((ms) => ms.filter((m) => !list.some((x) => x.id === `${side}-${m.id}`)));
    },
    [side]
  );
  const load = useCallback(async () => {
    const n = ++order.current;
    try {
      const q = new URLSearchParams(Object.entries(where).filter(([, v]) => v));
      const r = await fetch(`/api/chat?${q}`, { cache: "no-store" });
      if (r.ok && n === order.current) show((await r.json()).messages);
    } catch {}
  }, [where, show]);

  useEffect(() => {
    const quiet = {};
    const c = connect(
      { chat: where },
      {
        onOpen: load, // anything sent between drawing the page and connecting
        onCheck: load,
        onEvent: (e) => {
          if (e.t === "messages") return load();
          if (e.t !== "typing" || (side === "customer" && e.side === side)) return; // not my own other device
          clearTimeout(quiet[e.id]);
          setTyping(({ [e.id]: _, ...rest }) => (e.on ? { ...rest, [e.id]: e.name } : rest));
          if (e.on) quiet[e.id] = setTimeout(() => setTyping(({ [e.id]: _, ...rest }) => rest), 6000);
        },
      }
    );
    line.current = c;
    return () => {
      Object.values(quiet).forEach(clearTimeout);
      c.close();
    };
  }, [where, load, side]);

  // ---- "typing": said at most every 3 seconds, taken back after a pause. Never for team notes. ----
  const said = useRef({ at: 0, stop: null });
  const sayTyping = useCallback((on) => {
    const s = said.current;
    clearTimeout(s.stop);
    if (on) {
      if (Date.now() - s.at > 3000) {
        line.current?.send({ t: "typing", on: true });
        s.at = Date.now();
      }
      s.stop = setTimeout(() => sayTyping(false), 4000);
    } else if (s.at) {
      line.current?.send({ t: "typing", on: false });
      s.at = 0;
    }
  }, []);

  // ---- attachments ----
  const add = (list) => {
    const ok = [];
    for (const file of list) {
      const ext = (file.name || "").split(".").pop().toLowerCase();
      if (!EXT.includes(ext) && !/^image\/(png|jpeg|webp)$/.test(file.type))
        toast.error(`${file.name}: use a picture, PDF, Word, Illustrator, Photoshop or ZIP file.`);
      else if (file.size > MAX_FILE_BYTES) toast.error(`${file.name} is over ${MAX_FILE_BYTES / 1048576} MB.`);
      else
        ok.push({
          key: newId(),
          file,
          url: /^image\/(png|jpeg|webp)$/.test(file.type) ? URL.createObjectURL(file) : null,
        });
    }
    if (picked.length + ok.length > MAX_FILES) toast.info(`Up to ${MAX_FILES} files in one message.`);
    setPicked([...picked, ...ok].slice(0, MAX_FILES));
    input.current?.focus();
  };

  // ---- sending ----
  const update = (mid, change) => setMine((ms) => ms.map((m) => (m.id === mid ? { ...m, ...change } : m)));
  const deliver = async (m) => {
    update(m.id, { sending: true, failed: false });
    try {
      // Files already sent on an earlier try are not sent again.
      await Promise.all(
        m.picked.map(async (p) => {
          p.sent ||= await uploadToChat(where, p.file, (done) => {
            p.done = done;
            setMine((ms) => [...ms]);
          });
        })
      );
      const r = await post("/api/chat", {
        ...where,
        body: m.text,
        internal: m.internal,
        sendId: m.id,
        files: m.picked.map((p) => p.sent),
      });
      order.current++;
      show(r.messages);
    } catch (e) {
      update(m.id, { sending: false, failed: true });
      toast.error(e.message);
    }
  };
  const send = () => {
    const body = text.trim();
    if (!body && !picked.length) return;
    sayTyping(false);
    const m = {
      id: newId(),
      at: Date.now(),
      side,
      by: "",
      text: body,
      internal: teamOnly,
      picked,
      files: picked.map((p) => ({
        id: p.key,
        name: p.file.name || "picture",
        size: p.file.size,
        picture: !!p.url,
        url: p.url,
        status: "sending",
      })),
      sending: true,
    };
    stick.current = true;
    setMine((ms) => [...ms, m]);
    setText("");
    setPicked([]);
    deliver(m);
    input.current?.focus();
  };

  // ---- layout ----
  const all = [...got, ...mine];
  const src = (f, whole = false) =>
    f.url ||
    `/api/files/${f.id}?${new URLSearchParams({ ...(k ? { k } : {}), ...(whole ? {} : { view: 1, ...(f.small ? { small: 1 } : {}) }) })}`;
  const gallery = all.flatMap((m) =>
    m.files
      .filter((f) => f.picture && (f.url || f.status === "clean"))
      .map((f) => ({
        id: f.id,
        src: f.url || `/api/files/${f.id}?${new URLSearchParams({ ...(k ? { k } : {}), view: 1 })}`,
        alt: f.name,
        caption: f.name,
        download: f.url ? null : src(f, true),
      }))
  );
  const names = Object.values(typing);
  const bottom = () => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
    setBelow(false);
  };
  const count = all.length + (names.length ? 1 : 0);
  useIsoLayoutEffect(() => {
    const t = input.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${Math.min(t.scrollHeight, 132)}px`;
  }, [text]);
  // Runs after every draw: a message can also grow (its name appears, a file finishes) and the writing box can too.
  useIsoLayoutEffect(() => {
    if (stick.current) bottom();
  });

  const drop = canSend && {
    onDragOver: (e) => {
      if (![...e.dataTransfer.types].includes("Files")) return;
      e.preventDefault();
      setDrag(true);
    },
    onDragLeave: (e) => !e.currentTarget.contains(e.relatedTarget) && setDrag(false),
    onDrop: (e) => {
      e.preventDefault();
      setDrag(false);
      add([...e.dataTransfer.files]);
    },
  };
  return (
    <div className={cx("relative flex min-h-0 flex-col", height, className)} {...drop}>
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          if (stick.current && below) setBelow(false);
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3"
        tabIndex={0}
        role="log"
        aria-label="Conversation"
      >
        {count ? (
          <ul>
            {all.map((m, i) => {
              const p = all[i - 1],
                n = all[i + 1];
              const joins = (a, b) =>
                a &&
                b &&
                a.side === b.side &&
                a.by === b.by &&
                a.internal === b.internal &&
                Math.abs(b.at - a.at) < 5 * 60000;
              const day = !p || dayOf(p.at) !== dayOf(m.at),
                own = m.side === side;
              return [
                day && (
                  <li
                    key={`d${m.id}`}
                    className="my-4 text-center text-xs font-medium text-muted first:mt-0"
                    suppressHydrationWarning
                  >
                    {dayName(m.at)}
                  </li>
                ),
                <Bubble
                  key={m.id}
                  m={m}
                  mine={own}
                  first={day || !joins(p, m)}
                  last={!joins(m, n) || dayOf(n.at) !== dayOf(m.at)}
                  // Customers know their own name; staff see which colleague wrote.
                  showName={!!m.by && (!own || side === "staff")}
                  src={src}
                  onOpen={(f) => setOpen(gallery.findIndex((g) => g.id === f.id))}
                  onRetry={deliver}
                />,
              ];
            })}
            {names.length > 0 && <Typing name={names[0]} />}
          </ul>
        ) : (
          <div className="grid h-full place-items-center px-6 text-center">
            <div>
              <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-tint text-mark">
                <Icon name="mail" size={24} />
              </span>
              <p className="font-medium">No messages yet</p>
              <p className="mt-1 text-sm text-muted">
                {side === "staff"
                  ? "Write to the customer here."
                  : "Ask us anything about this job. You can send pictures and files too."}
              </p>
            </div>
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {names.length ? `${names[0]} is typing` : ""}
      </p>
      {below && (
        <button
          type="button"
          onClick={bottom}
          className="absolute bottom-20 left-1/2 flex min-h-[40px] -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary shadow-md"
        >
          <Icon name="down" size={14} />
          New message
        </button>
      )}
      {canSend && (
        <div className="shrink-0">
          {side === "staff" && (
            <div className="mb-2 flex gap-2" role="radiogroup" aria-label="Who sees this message">
              {[
                [false, "To the customer"],
                [true, "Team only"],
              ].map(([v, label]) => (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={teamOnly === v}
                  onClick={() => {
                    setTeamOnly(v);
                    if (v) sayTyping(false);
                  }}
                  className={cx(
                    "min-h-[44px] rounded-full px-4 text-sm font-medium transition-colors",
                    teamOnly === v ? "chip-on" : "bg-panel text-fg"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {picked.length > 0 && (
            <ul className="mb-2 flex gap-2 overflow-x-auto pb-1 pt-2" aria-label="Files to send">
              {picked.map((p) => (
                <li key={p.key} className="relative shrink-0">
                  {p.url ? (
                    <img src={p.url} alt={p.file.name} className="h-16 w-16 rounded-[14px] object-cover" />
                  ) : (
                    <span className="flex h-16 w-40 items-center gap-2 rounded-[14px] bg-panel px-3 text-sm">
                      <Icon name="file" size={20} />
                      <span className="min-w-0">
                        <span className="block truncate">{p.file.name}</span>
                        <span className="text-xs text-muted">{sizeOf(p.file.size)}</span>
                      </span>
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${p.file.name}`}
                    onClick={() => setPicked(picked.filter((x) => x !== p))}
                    className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-fg text-page"
                  >
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 10 10"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M1 1l8 8M9 1L1 9" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className={cx("flex items-end gap-1 rounded-[26px] p-1", teamOnly ? "bg-warning-bg" : "bg-panel")}>
            <input
              ref={chooser}
              type="file"
              multiple
              accept={ACCEPT}
              hidden
              onChange={(e) => {
                add([...e.target.files]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              aria-label="Attach pictures or files"
              title="Attach pictures or files"
              onClick={() => chooser.current?.click()}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg transition active:scale-95"
            >
              <Icon name="clip" size={26} />
            </button>
            <textarea
              ref={input}
              rows={1}
              value={text}
              maxLength={4000}
              aria-label={teamOnly ? "Team note" : "Message"}
              placeholder={teamOnly ? "Note for the team" : "Write a message"}
              onChange={(e) => {
                setText(e.target.value);
                if (!teamOnly) sayTyping(!!e.target.value.trim());
              }}
              onBlur={() => sayTyping(false)}
              onPaste={(e) => {
                const fs = [...(e.clipboardData?.files || [])];
                if (fs.length) {
                  e.preventDefault();
                  add(fs);
                }
              }}
              onKeyDown={(e) => {
                // Enter sends on a computer; on a phone it starts a new line, as in other chat apps.
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                if (window.matchMedia("(pointer: coarse)").matches) return;
                e.preventDefault();
                send();
              }}
              className="max-h-[132px] min-h-[44px] min-w-0 flex-1 resize-none bg-transparent px-1 py-[11px] text-[16px] leading-[22px] text-fg outline-none placeholder:text-muted"
            />
            <button
              type="button"
              aria-label="Send"
              title="Send"
              disabled={!text.trim() && !picked.length}
              // Keep the keyboard open on phones.
              onPointerDown={(e) => e.preventDefault()}
              onClick={send}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition active:scale-95 disabled:opacity-40"
            >
              {mine.some((m) => m.sending && m.picked.length) ? <Spinner size={18} /> : <Icon name="send" size={20} />}
            </button>
          </div>
        </div>
      )}
      {drag && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-[20px] bg-tint/95 font-semibold">
          Drop to attach
        </div>
      )}
      <Lightbox items={gallery} index={open} onClose={() => setOpen(null)} onIndex={setOpen} />
    </div>
  );
}
