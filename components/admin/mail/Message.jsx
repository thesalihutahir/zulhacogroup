"use client";
import { useEffect, useRef, useState } from "react";
import { Avatar, Button, Icon } from "@/components/ui/core";
import { shortLink } from "@/lib/core/mailboxes.js";
import { sizeOf } from "./parts";

/** One email of a conversation. */
export default function Message({ m, open: first, card }) {
  const [open, setOpen] = useState(first),
    [more, setMore] = useState(false),
    [pictures, setPictures] = useState(false),
    d = m.design,
    earlier = d ? !!d.fold : !!m.quote,
    everyone = [...m.to, ...m.cc].join(", ") || "us";
  return (
    <article
      className={card ? "overflow-hidden rounded-card bg-card shadow-sm" : "border-line/60 [&+article]:border-t"}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 px-5 pb-3 pt-4 text-left"
      >
        <Avatar name={m.mine ? m.by || m.from : m.from} size={40} />
        <span className="min-w-0 flex-1 leading-snug">
          <span className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{m.mine && m.by ? m.by : m.from}</span>
            <span className="shrink-0 text-[13px] text-muted" suppressHydrationWarning>
              {m.when}
            </span>
          </span>
          <span className={`block text-[13px] text-muted ${open ? "break-words" : "truncate"}`}>
            {open ? `${m.email} to ${everyone}` : m.text.slice(0, 120)}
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
            <Design doc={(pictures || !d.held ? d.head : d.held) + (d.fold && !more ? d.fold : "") + d.html} />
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
          <Files files={m.files} />
        </div>
      )}
    </article>
  );
}

function Files({ files }) {
  if (!files.length) return null;
  const all = () =>
    files.forEach((f, i) =>
      setTimeout(() => {
        const a = document.createElement("a");
        a.href = f.url;
        a.download = f.name;
        a.click();
      }, i * 400)
    );
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {files.map((f) => (
        <li key={f.url} className="max-w-full">
          <a
            href={f.view || f.url}
            {...(f.view ? { target: "_blank", rel: "noreferrer" } : { download: f.name })}
            className="press flex max-w-full items-center gap-2.5 rounded-[14px] bg-tint px-3.5 py-2.5 text-[14px] text-fg no-underline"
          >
            <Icon
              name={f.picture ? "image" : /\.pdf$/i.test(f.name) ? "pdf" : "file"}
              size={20}
              className="shrink-0 text-link"
            />
            <span className="min-w-0 truncate font-medium">{f.name}</span>
            <span className="shrink-0 text-muted">{sizeOf(f.size)}</span>
          </a>
        </li>
      ))}
      {files.length > 1 && (
        <li>
          <button
            type="button"
            onClick={all}
            className="flex min-h-[44px] items-center gap-1.5 px-2 text-[14px] font-semibold text-link"
          >
            <Icon name="download" size={17} />
            Save all
          </button>
        </li>
      )}
    </ul>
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
export function Design({ doc, className = "-mx-5 block last:-mb-5 w-[calc(100%+40px)] max-w-none bg-white" }) {
  const ref = useRef(null),
    [height, setHeight] = useState(160);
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
      className={className}
    />
  );
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** Prints a conversation: every email with who wrote it and when. Scripts stay off; only printing is allowed. */
export function printMail(t) {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin allow-modals");
  frame.style.cssText = "position:fixed;width:794px;height:10px;left:-9999px;top:0;border:0";
  const one = (m) =>
    `<section><p class="zp"><b>${esc(m.mine && m.by ? m.by : m.from)}</b> (${esc(m.email)}), ${esc(m.when)}<br>To ${esc([...m.to, ...m.cc].join(", "))}</p>${
      m.design ? (m.design.fold || "") + m.design.html : `<p style="white-space:pre-wrap">${esc(m.text)}</p>`
    }${m.files.length ? `<p class="zp">Files: ${esc(m.files.map((f) => f.name).join(", "))}</p>` : ""}</section>`;
  const head = t.messages.find((m) => m.design)?.design.head || "<!doctype html><body>";
  frame.srcdoc = `${head}<style>h1{font:700 20px Arial}.zp{font:13px/1.5 Arial;color:#444}section{border-top:1px solid #ccc;padding:12px 0}</style><h1>${esc(t.subject)}</h1>${t.messages.map(one).join("")}`;
  frame.onload = () => {
    frame.contentWindow.onafterprint = () => frame.remove();
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  document.body.append(frame);
}
