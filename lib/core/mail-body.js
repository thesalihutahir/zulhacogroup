// What a person writes in the admin's Email: the few kinds of formatting allowed, its plain words, and the words an email
// is found by. Pure, so the website, /api/app and the tests agree.
import { withoutLinks } from "./mailboxes.js";

const SAME = { strong: "b", em: "i", div: "p", ins: "u" };
const KEEP = new Set(["p", "br", "b", "i", "u", "ul", "ol", "li", "a", "blockquote", "img"]);
const BLOCKS = new Set(["p", "ul", "ol", "li", "blockquote"]);
const GONE = /<(script|style|head|title|template|svg|math|iframe|object|noscript)\b[\s\S]*?(<\/\1\s*>|$)/gi;
const text = (s) =>
  s
    .replace(/&(?!(#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,30});)/gi, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
const attr = (raw, name) => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(raw);
  return m ? (m[2] ?? m[3] ?? m[4] ?? "").trim() : "";
};
/** "www.a.com" → "https://www.a.com"; null for anything a link in an email may not open. */
export function safeLink(href) {
  const h = String(href || "")
    .replace(/&amp;/g, "&")
    .replace(/[\u0000-\u0020]/g, "");
  if (/^(https?:\/\/|mailto:|tel:)[^\s"'<>]+$/i.test(h)) return h;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#][^\s"'<>]*)?$/i.test(h) ? `https://${h}` : null;
}

/** The writing box's HTML with only what we allow, always well formed. Pictures are the ones inside the email (cid:…). */
export function cleanBody(html) {
  const out = [],
    open = [];
  const shut = (to) => {
    while (open.length > to) out.push(`</${open.pop()}>`);
  };
  // Words outside any paragraph get one of their own.
  const inside = () => {
    if (open.length) return;
    out.push("<p>");
    open.push("p");
  };
  const src = String(html || "")
    .slice(0, 200_000)
    .replace(/<!--[\s\S]*?(-->|$)/g, "")
    .replace(GONE, "");
  for (const [, tag, words] of src.matchAll(/(<\/?[a-z][^>]*>)|([^<]+|<)/gi)) {
    if (!tag) {
      if (words.trim()) inside();
      if (open.length) out.push(text(words));
      continue;
    }
    const [, close, name, rest] = /^<(\/?)([a-z][a-z0-9]*)([^>]*)>$/i.exec(tag) || [];
    let t = String(name || "").toLowerCase();
    t = SAME[t] || t;
    if (!KEEP.has(t)) continue;
    if (!close && !BLOCKS.has(t)) inside();
    if (t === "br") out.push("<br>");
    else if (t === "img") {
      const cid = /^cid:([\w-]{4,40})$/.exec(attr(rest, "src"))?.[1];
      if (cid && !close) out.push(`<img src="cid:${cid}">`);
    } else if (close) {
      const i = open.lastIndexOf(t);
      if (i >= 0) shut(i);
    } else {
      // A paragraph ends the one before it; so does a list item.
      const from = Math.max(open.lastIndexOf("ul"), open.lastIndexOf("ol"), open.lastIndexOf("blockquote")) + 1;
      if (BLOCKS.has(t)) {
        const p = open.indexOf(t === "li" ? "li" : "p", from);
        if (p >= 0) {
          // Browsers put a list inside the paragraph it was started in; without its words that one is nothing.
          if (t !== "li" && out.at(-1) === "<p>" && t !== "p") {
            out.pop();
            open.pop();
          } else shut(p);
        }
      }
      if (t === "li" && !["ul", "ol"].includes(open.at(-1))) continue;
      if (t === "a") {
        const href = safeLink(attr(rest, "href"));
        if (!href || open.includes("a")) continue;
        out.push(`<a href="${text(href).replace(/"/g, "&quot;")}">`);
      } else out.push(`<${t}>`);
      if (open.length < 40) open.push(t);
      else out.pop();
    }
  }
  shut(0);
  return out
    .join("")
    .replace(/<p>(\s|&nbsp;)*<\/p>/g, "<p><br></p>")
    .replace(/(<p><br><\/p>|\s)+$/, "");
}
/** Which of the pictures added to an email are inside its words. */
export const picturesIn = (html) => [...String(html || "").matchAll(/<img src="cid:([\w-]+)">/g)].map((m) => m[1]);

const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const plain = (s) =>
  s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, e) => {
    if (e[0] !== "#") return ENTITY[e.toLowerCase()] ?? all;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
  });
/** The words of cleanBody's HTML, for people whose mail app shows no design, for lists and for quoting. */
export function bodyText(html) {
  const lists = [];
  return plain(
    String(html || "")
      .replace(/<a href="([^"]*)">([\s\S]*?)<\/a>/g, (_, href, label) => {
        const l = label.replace(/<[^>]+>/g, ""),
          bare = (x) => x.replace(/^(https?:\/\/|mailto:|tel:)/i, "").replace(/\/$/, "");
        return bare(l) === bare(href) ? l : `${l} (${href.replace(/^(mailto|tel):/i, "")})`;
      })
      .replace(/<(\/?)(\w+)[^>]*>/g, (_, close, t) => {
        if (t === "ul" || t === "ol") {
          if (close) lists.pop();
          else lists.push(t === "ol" ? 1 : 0);
          return close ? "" : "\n";
        }
        if (t === "li") {
          if (close) return "\n";
          const n = lists.at(-1);
          if (n) lists[lists.length - 1]++;
          return n ? `${n}. ` : "• ";
        }
        if (t === "br") return "\n";
        return close && (t === "p" || t === "blockquote") ? "\n" : "";
      })
  )
    .replace(/\n\n\n+/g, "\n\n")
    .trim();
}
/** Plain writing (older app versions send this) as the same HTML. */
export const fromText = (s) =>
  String(s || "")
    .trim()
    .split(/\r?\n/)
    .map(
      (l) =>
        `<p>${
          text(l).replace(
            /\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)]/g,
            (u) => `<a href="${u.replace(/"/g, "&quot;")}">${u}</a>`
          ) || "<br>"
        }</p>`
    )
    .join("");

const wordsIn = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .match(/[\p{L}\p{N}]+/gu) || [];
const LONG = 14;
/** The words an email can be found by: names, addresses and the subject also by their beginnings ("ami" finds Amina). */
export function findWords({ about = [], body = "", most = 200 }) {
  const out = new Set();
  for (const w of about.flatMap(wordsIn).slice(0, 80))
    for (let n = 2; n <= Math.min(w.length, LONG); n++) out.add(w.slice(0, n));
  let left = most;
  for (const w of wordsIn(withoutLinks(String(body).slice(0, 20_000)))) {
    if (w.length < 3 || out.has(w.slice(0, LONG))) continue;
    out.add(w.slice(0, LONG));
    if (!--left) break;
  }
  return [...out].slice(0, 700);
}
/** What was typed in the search box as words to look for, the longest first. */
export const searchWords = (q) =>
  [...new Set(wordsIn(String(q || "").slice(0, 100)).map((w) => w.slice(0, LONG)))]
    .filter((w) => w.length > 1)
    .sort((a, b) => b.length - a.length)
    .slice(0, 6);
