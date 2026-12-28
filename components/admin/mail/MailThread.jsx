"use client";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/api-client";
import { useRouter } from "@/lib/navigation";
import { Avatar, Button, Icon } from "@/components/ui/core";
import { useToast } from "@/components/ui/feedback";
import { heardHere } from "@/components/live/LiveUpdates";
import { shortLink } from "@/lib/core/mailboxes.js";
import { useAct } from "../useAct";
import Composer, { sizeOf } from "./Composer";

/** One conversation: every message, then the box to answer in. */
export default function MailThread({ t }) {
  const { busy, run } = useAct(),
    toast = useToast(),
    router = useRouter(),
    [writing, setWriting] = useState(null); // "reply" | "all"
  const move = (action) => post("/api/admin/mail", { action, box: t.box.id, id: t.id });
  // Opening it is reading it. Tried once for each new message.
  const read = useRef(null),
    newest = t.messages.at(-1)?.id;
  useEffect(() => {
    if (!t.unread || read.current === newest) return;
    read.current = newest;
    post("/api/admin/mail", { action: "read", box: t.box.id, id: t.id })
      .then(() => heardHere(["inbox"])) // the number in the menu goes down at once
      .catch(() => {});
  }, [t.unread, t.box.id, t.id, newest]);
  const leave = async (action, msg) => {
    if (await run(() => move(action), msg)) router.push("/admin/mail");
  };
  const { to, cc } = t.reply;
  return (
    <div className="space-y-3">
      {t.messages.map((m, i) => (
        <Message key={m.id} m={m} open={i >= t.messages.length - 2} />
      ))}
      {writing ? (
        <Composer
          key={writing}
          boxes={[t.box]}
          box={t.box.id}
          thread={t.id}
          to={to.join(", ")}
          cc={writing === "all" ? cc.join(", ") : ""}
          onClose={() => setWriting(null)}
          onSent={() => {
            setWriting(null);
            router.refresh();
          }}
        />
      ) : (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button icon="send" onClick={() => setWriting("reply")}>
            Reply
          </Button>
          {cc.length > 0 && (
            <Button variant="soft" onClick={() => setWriting("all")}>
              Reply to all
            </Button>
          )}
          {t.place !== "done" && t.place !== "bin" && (
            <Button variant="soft" icon="check" disabled={busy} onClick={() => leave("done", "Moved to Done.")}>
              Done
            </Button>
          )}
          {(t.place === "done" || t.place === "bin") && (
            <Button variant="soft" disabled={busy} onClick={() => run(() => move("inbox"), "Back in the inbox.")}>
              Move to inbox
            </Button>
          )}
          {t.place !== "bin" && (
            <>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={async () => {
                  try {
                    await move("unread");
                    router.push("/admin/mail");
                  } catch (e) {
                    toast.error(e.message);
                  }
                }}
              >
                Mark as not read
              </Button>
              <Button variant="ghost" icon="trash" disabled={busy} onClick={() => leave("bin", "Moved to the bin.")}>
                Delete
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Message({ m, open: first }) {
  const [open, setOpen] = useState(first),
    [more, setMore] = useState(false),
    [pictures, setPictures] = useState(false),
    d = m.design,
    earlier = d ? !!d.fold : !!m.quote;
  return (
    <article className="overflow-hidden rounded-card bg-card shadow-sm">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-start gap-3 px-5 pb-3 pt-4 text-left"
      >
        <Avatar name={m.from} size={40} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{m.from}</span>
            <span className="shrink-0 text-[13px] text-muted" suppressHydrationWarning>
              {m.when}
            </span>
          </span>
          <span className={`block text-[13px] text-muted ${open ? "break-words" : "truncate"}`}>
            {open
              ? `${m.mine ? (m.by ? `Sent by ${m.by}` : m.email) : m.email} to ${[...m.to, ...m.cc].join(", ") || "us"}`
              : m.text.slice(0, 120)}
          </span>
        </span>
      </button>
      {open && (
        <div className="space-y-4 px-5 pb-5">
          {m.sender === "no" && (
            <p className="flex gap-2 rounded-row bg-warning-bg px-4 py-3 text-sm text-warning-fg" role="note">
              <Icon name="alert" size={18} className="mt-px shrink-0" />
              We could not confirm who sent this. Do not pay, sign in or share anything because of it until you have
              called them.
            </p>
          )}
          {m.bcc.length > 0 && <p className="text-sm text-muted">Hidden copy to {m.bcc.join(", ")}</p>}
          {d?.held && !pictures && (
            <Button size="sm" variant="soft" icon="image" onClick={() => setPictures(true)}>
              Show pictures
            </Button>
          )}
          {d ? (
            <Design d={d} more={more} pictures={pictures} />
          ) : (
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">
              <Words text={m.text || "This email has no words."} />
            </p>
          )}
          {m.note && <p className="text-sm text-muted">{m.note}</p>}
          {earlier && (
            <Button size="sm" variant="soft" onClick={() => setMore(!more)}>
              {more ? "Hide earlier messages" : "Show earlier messages"}
            </Button>
          )}
          {more && !d && (
            <p className="whitespace-pre-wrap break-words border-l-2 border-line pl-4 text-sm text-muted">{m.quote}</p>
          )}
          {m.files.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {m.files.map((f) => (
                <li key={f.url} className="max-w-full">
                  <a
                    href={f.view || f.url}
                    {...(f.view ? { target: "_blank", rel: "noreferrer" } : { download: f.name })}
                    className="press flex max-w-full items-center gap-2.5 rounded-row bg-tint px-3.5 py-2.5 text-sm text-fg no-underline"
                  >
                    <Icon name={f.picture ? "image" : "file"} size={20} className="shrink-0 text-primary" />
                    <span className="min-w-0 truncate font-medium">{f.name}</span>
                    <span className="shrink-0 text-muted">{sizeOf(f.size)}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}

/** Web addresses in the words can be tapped. Very long ones, as in emails sent by machines, are shown short. */
function Words({ text }) {
  return text.split(/(https?:\/\/[^\s<>]+[^\s<>.,;:!?)\]])/g).map((s, i) =>
    i % 2 ? (
      <a key={i} href={s} target="_blank" rel="noopener noreferrer nofollow" className="break-words text-link">
        {shortLink(s)}
      </a>
    ) : (
      s
    )
  );
}

/** The email as its sender designed it, in a sealed frame: nothing in it can run or reach the admin. The frame is as
 *  tall as the email, and a layout wider than the page is made smaller to fit, as on a phone. */
function Design({ d, more, pictures }) {
  const ref = useRef(null),
    [height, setHeight] = useState(160),
    doc = (pictures || !d.held ? d.head : d.held) + (d.fold && !more ? d.fold : "") + d.html;
  useEffect(() => {
    const frame = ref.current;
    let width = 0;
    const measure = () => {
      const root = frame.contentDocument?.documentElement,
        body = frame.contentDocument?.body;
      if (!body || !root.clientWidth) return;
      if (root.clientWidth !== width) body.style.zoom = "";
      width = root.clientWidth;
      if (root.scrollWidth > width + 1) body.style.zoom = (Number(body.style.zoom) || 1) * (width / root.scrollWidth);
      setHeight(Math.min(30000, Math.max(60, Math.ceil(root.getBoundingClientRect().height))));
    };
    // Pictures arrive one by one, and the frame's own "loaded" waits for the slowest.
    const early = setInterval(measure, 300);
    let grows;
    const loaded = () => {
      clearInterval(early);
      measure();
      grows?.disconnect();
      grows = new ResizeObserver(measure);
      if (frame.contentDocument?.body) grows.observe(frame.contentDocument.body);
    };
    frame.addEventListener("load", loaded);
    window.addEventListener("resize", measure);
    return () => {
      clearInterval(early);
      grows?.disconnect();
      frame.removeEventListener("load", loaded);
      window.removeEventListener("resize", measure);
    };
  }, [doc]);
  return (
    <iframe
      ref={ref}
      title="The email"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      srcDoc={doc}
      style={{ height, colorScheme: "light" }}
      className="-mx-5 block last:-mb-5 w-[calc(100%+40px)] max-w-none bg-white"
    />
  );
}
