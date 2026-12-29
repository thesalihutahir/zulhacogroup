"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useDialogs } from "@/components/ui/feedback";
import { safeLink } from "@/lib/core/mail-body.js";
import { Tool } from "./parts";

const MARKS = [
  ["bold", "text-bold", "Bold"],
  ["italic", "text-italic", "Italic"],
  ["insertUnorderedList", "text-list", "List"],
  ["insertOrderedList", "text-numbers", "Numbered list"],
];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Where an email is written: bold, italic, lists, links, quotes and pictures. What the browser makes of it is cleaned
 *  on the server (lib/core/mail-body.js). `views`: { key: address } of pictures already in it.
 *  ref: { html(), insert(html), picture(key, url), focus() }. `tools(marks)` places the formatting buttons. */
const Editor = forwardRef(function Editor(
  { start, views = {}, onType, onFiles, onSend, label, minHeight, tools },
  ref
) {
  const box = useRef(null),
    kept = useRef(null), // where the cursor was, while a question or a file window is open
    dialogs = useDialogs(),
    [on, setOn] = useState({}),
    [empty, setEmpty] = useState(!start);
  useEffect(() => {
    box.current.innerHTML = String(start || "").replace(
      /<img src="cid:([\w-]+)">/g,
      (_, key) => `<img src="${esc(views[key] || "")}" data-cid="${key}" alt="">`
    );
    document.execCommand("defaultParagraphSeparator", false, "p");
    // The text belongs to the browser from here on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const look = () => {
      const s = window.getSelection();
      if (!s.rangeCount || !box.current?.contains(s.anchorNode)) return;
      kept.current = s.getRangeAt(0).cloneRange();
      const now = Object.fromEntries(MARKS.map(([c]) => [c, document.queryCommandState(c)]));
      setOn((was) => (MARKS.every(([c]) => was[c] === now[c]) ? was : now));
    };
    document.addEventListener("selectionchange", look);
    return () => document.removeEventListener("selectionchange", look);
  }, []);
  const back = () => {
    box.current.focus();
    if (!kept.current) {
      kept.current = document.createRange();
      kept.current.selectNodeContents(box.current);
      kept.current.collapse(false);
    }
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(kept.current);
  };
  const typed = () => {
    setEmpty(!box.current.textContent.trim() && !box.current.querySelector("img,li"));
    onType();
  };
  const run = (command, value) => {
    back();
    document.execCommand(command, false, value);
    typed();
  };
  const link = async () => {
    const words = window.getSelection().toString();
    const to = await dialogs.prompt({ title: "Add a link", label: "Web address", confirmLabel: "Add" });
    const href = to && safeLink(to);
    if (!href) return;
    if (words) run("createLink", href);
    else run("insertHTML", `<a href="${esc(href)}">${esc(to.trim())}</a>&nbsp;`);
  };
  const quote = () => {
    back();
    const inside = window.getSelection().anchorNode?.parentElement?.closest("blockquote");
    run("formatBlock", inside ? "p" : "blockquote");
  };
  useImperativeHandle(ref, () => ({
    html: () => {
      const copy = box.current.cloneNode(true);
      for (const img of copy.querySelectorAll("img"))
        if (img.dataset.cid) img.setAttribute("src", `cid:${img.dataset.cid}`);
        else img.remove();
      return copy.innerHTML;
    },
    insert: (html) => run("insertHTML", html),
    picture: (key, url) => run("insertHTML", `<img src="${esc(url)}" data-cid="${key}" alt=""><p><br></p>`),
    dropPicture: (key) => {
      box.current.querySelector(`img[data-cid="${key}"]`)?.remove();
      typed();
    },
    focus: back,
  }));
  const hold = (e) => e.preventDefault(); // the cursor stays in the text
  const marks = (
    <div role="toolbar" aria-label="Formatting" className="flex items-center sm:gap-0.5" onMouseDown={hold}>
      {MARKS.map(([command, icon, name]) => (
        <Tool
          key={command}
          icon={icon}
          label={name}
          on={on[command]}
          aria-pressed={!!on[command]}
          onClick={() => run(command)}
        />
      ))}
      <Tool icon="text-link" label="Link" onClick={link} />
      <Tool icon="text-quote" label="Quote" onClick={quote} className="hidden sm:grid" />
    </div>
  );
  return (
    <>
      <div className="relative">
        {empty && (
          <p
            aria-hidden="true"
            className="pointer-events-none absolute left-5 top-5 text-base text-muted sm:text-[15px]"
          >
            Write your email
          </p>
        )}
        <div
          ref={box}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={label}
          spellCheck
          style={{ minHeight }}
          className="mail-words px-5 py-5 text-base leading-relaxed outline-none sm:text-[15px]"
          onInput={typed}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              onSend();
            }
          }}
          onPaste={(e) => {
            const files = [...e.clipboardData.files];
            e.preventDefault();
            if (files.length) return onFiles(files, true);
            const text = e.clipboardData.getData("text/plain");
            document.execCommand(
              "insertHTML",
              false,
              text.includes("\n")
                ? text
                    .split(/\r?\n/)
                    .map((l) => `<p>${esc(l) || "<br>"}</p>`)
                    .join("")
                : esc(text)
            );
          }}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            onFiles([...e.dataTransfer.files], true);
          }}
        />
      </div>
      {tools(marks)}
    </>
  );
});
export default Editor;
