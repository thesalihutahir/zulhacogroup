// The company's own email addresses, and the pure parts of reading and writing mail in the admin (Email). No server
// imports, so the website, /api/app and the tests agree. Where each address also forwards to, and who owns the personal
// ones, is private and lives in the MAIL_FORWARD secret (README, "Company email").
export const MAIL_DOMAIN = "zulhacogroup.com";

const MONEY = ["finance:ledger_view", "payments:record"];
/** `name` is what people receiving our mail see. `also`: one of these is needed as well. `own`: belongs to one person. */
export const MAILBOXES = [
  { id: "info", name: "Zulhaco Group", division: "group", about: "General questions" },
  { id: "contact", name: "Zulhaco Group", division: "group", about: "Website and customers" },
  {
    id: "accounts",
    name: "Zulhaco Group Accounts",
    division: "group",
    also: MONEY,
    about: "Payments and receipts",
  },
  { id: "prints", name: "Zulhaco Prints", division: "prints", about: "Zulhaco Prints" },
  { id: "multimedia", name: "Zulhaco Multimedia", division: "multimedia", about: "Zulhaco Multimedia" },
  { id: "apparel", name: "Zulhaco Apparel", division: "apparel", about: "Zulhaco Apparel" },
  { id: "aid", name: "Zulhaco Aid", division: "aid", about: "Zulhaco Aid" },
  { id: "thesalihutahir", own: true },
  { id: "aikhaleel", own: true },
];
/** Names no staff member can have: ours already, or ones that mail servers and customers take for the company. */
const RESERVED = new Set(
  "admin administrator postmaster hostmaster webmaster abuse security support help sales orders billing payments finance hr jobs careers office team staff all ceo cfo coo cmo legal privacy noreply no-reply mailer-daemon root zulhaco group".split(
    " "
  )
);
/** Why a staff member cannot have this name before the @, or null when they can. */
export function nameProblem(name) {
  if (!/^[a-z](?:[a-z0-9]|[.-](?=[a-z0-9])){1,29}$/.test(name))
    return "Use 2 to 30 small letters or numbers for the company email, starting with a letter. A dot is fine in the middle.";
  if (mailbox(name) || RESERVED.has(name)) return `${addressOf(name)} is kept for the company. Choose another name.`;
  return null;
}
/** "Halima Yusuf" → "halima", or "halima.yusuf" when that is taken; "" when neither can be used. */
export function suggestName(full, taken = []) {
  const [first = "", ...rest] = String(full || "")
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .trim()
    .split(/\s+/);
  return [first, `${first}.${rest.at(-1) || ""}`].find((n) => !nameProblem(n) && !taken.includes(n)) || "";
}
export const mailbox = (id) => MAILBOXES.find((b) => b.id === id) || null;
export const addressOf = (id) => `${id}@${MAIL_DOMAIN}`;
/** "Prints+orders@zulhacogroup.com" → "prints"; null when it is not at our domain. */
export function nameAt(address) {
  const [user, host] = String(address || "")
    .trim()
    .toLowerCase()
    .split("@");
  return host === MAIL_DOMAIN ? user.split("+")[0] || null : null;
}

/** The MAIL_FORWARD secret: { "prints": "someone@example.com", … }. For a personal address it is also whose it is. */
export function forwards(raw) {
  try {
    const o = JSON.parse(raw || "{}");
    return Object.fromEntries(
      Object.entries(o)
        .filter(([k, v]) => mailbox(k) && typeof v === "string" && v.includes("@"))
        .map(([k, v]) => [k, v.trim().toLowerCase()])
    );
  } catch {
    return {};
  }
}

/** The company's addresses a person may read and write from, their own first. `can` is lib/rbac's. A personal one is
 *  theirs when they connected it (staff.ownBox, see lib/mail.js) or sign in with the email it forwarded to. The address
 *  given to a staff member is in their staff record (lib/mail.js adds it). */
export function boxesFor(staff, can, forward = {}) {
  if (!staff || !can(staff, "mail:use")) return [];
  const me = String(staff.email || "").toLowerCase();
  return MAILBOXES.filter((b) =>
    b.own
      ? staff.ownBox === b.id || (!!me && forward[b.id] === me)
      : can(staff, "mail:use", b.division) && (!b.also || b.also.some((c) => can(staff, c)))
  ).sort((a, b) => !!b.own - !!a.own);
}

/** The lists. Each is the conversations that carry the field, newest first. */
export const MAIL_VIEWS = [
  { id: "inbox", label: "Inbox", field: "inboxMs" },
  { id: "sent", label: "Sent", field: "sentMs" },
  { id: "done", label: "Done", field: "doneMs" },
  { id: "bin", label: "Bin", field: "binMs" },
];
const STARRED = { id: "starred", label: "Starred", field: "starMs" },
  SNOOZED = { id: "snoozed", label: "Snoozed", field: "snoozeMs" },
  DRAFTS = { id: "drafts", label: "Drafts", drafts: true },
  LATER = { id: "later", label: "Send later", drafts: true },
  SPAM = { id: "spam", label: "Spam", field: "spamMs" },
  [INBOX, SENT, DONE, BIN] = MAIL_VIEWS;
/** The folders of the two inboxes, as the pages list them. `where`: found by what is written on the conversation. */
export const foldersOf = (scope) =>
  scope === "mine"
    ? [INBOX, STARRED, SNOOZED, DRAFTS, LATER, SENT, DONE, SPAM, BIN]
    : scope === "company"
      ? [
          INBOX,
          { id: "open", label: "Unanswered", where: () => ["open", true] },
          { id: "helping", label: "Mine", where: (staff) => ["helperUid", staff.uid] },
          STARRED,
          SNOOZED,
          DRAFTS,
          LATER,
          SENT,
          DONE,
          SPAM,
          BIN,
        ]
      : MAIL_VIEWS;
export const BIN_DAYS = 30;

/** "<a@b> <c@d>" → ["a@b", "c@d"] */
export const messageIds = (s) => [...String(s || "").matchAll(/<([^<>\s]+)>/g)].map((m) => m[1]);
export const cleanId = (s) =>
  String(s || "")
    .trim()
    .replace(/^<|>$/g, "");
/** References for a reply: the first message and the most recent ones, inside what mail servers accept. */
export function referencesFor(earlier, last) {
  const all = [...new Set([...earlier, last].filter(Boolean))].map((x) => `<${x}>`);
  let out = all.length > 10 ? [all[0], ...all.slice(-9)] : all;
  while (out.join(" ").length > 1900 && out.length > 1) out = [...out.slice(0, 1), ...out.slice(2)];
  return out.join(" ");
}
export const plainSubject = (s) =>
  String(s || "")
    .replace(/^(\s*(re|fwd?|fw)\s*:\s*)+/i, "")
    .trim();
export const replySubject = (s) => `Re: ${plainSubject(s) || "(no subject)"}`;

/** Did the sender's own company confirm this email? "no" = it failed the check, or it claims to be from us and did not
 *  pass it. Cloudflare writes the first Authentication-Results line; later ones may be the sender's own invention. */
export function senderCheck(results, from) {
  const r = String(results || "").toLowerCase(),
    dmarc = /\bdmarc=(\w+)/.exec(r)?.[1],
    ours = String(from || "")
      .toLowerCase()
      .endsWith(`@${MAIL_DOMAIN}`);
  if (dmarc === "pass") return "yes";
  if (dmarc === "fail" || ours) return "no";
  return "unknown";
}
/** Newsletters, receipts from robots and automatic replies: kept, but nobody is disturbed for them. */
export const isAutomatic = (h) =>
  !!h("list-unsubscribe") ||
  !!h("list-id") ||
  /^(bulk|list|junk)$/i.test(h("precedence") || "") ||
  /^auto-/i.test(h("auto-submitted") || "");

/** An email's HTML without anything that could run or lead elsewhere by itself. The page also shows it in a sealed
 *  frame where scripts cannot run; this is the second lock. `src(cid)` gives the address of a picture inside it. */
export function safeHtml(html, src = () => "") {
  return String(html || "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|iframe|object|embed|noscript|template|svg|math)\b[\s\S]*?(<\/\1\s*>|$)/gi, "")
    .replace(/<\/?(script|iframe|object|embed|noscript|template|svg|math|meta|base|link|frame|frameset)\b[^>]*>/gi, "")
    .replace(/<\/?(form|input|button|select|textarea)\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src|action)\s*=\s*(["']?)\s*(javascript|vbscript)\s*:[^"'>\s]*/gi, "$1=$2#")
    .replace(/\starget\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(<img\b[^>]*?\ssrc\s*=\s*["']?\s*)http:/gi, "$1https:")
    .replace(/(["'(=]\s*)cid:([^"')\s>]+)/gi, (_, a, id) => {
      let cid = id;
      try {
        cid = decodeURIComponent(id);
      } catch {}
      return a + src(cid);
    });
}
/** The start of the page an email is shown in, on the website and in the app: nothing in it can run, and it loads
 *  nothing but pictures. `pictures`: also those on the internet. `own`: where the ones inside the email come from. The
 *  email's own styles win over these. A layout wider than the screen is made smaller by whoever shows it. */
export const mailHead = ({ pictures = true, own = "'self'", newTab = false } = {}) =>
  `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src ${pictures ? "https: " : ""}${own} data:"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">${newTab ? '<base target="_blank">' : ""}<style>:root{color-scheme:light}html,body{height:auto!important;min-height:0!important}body{display:flow-root;margin:0;padding:12px 20px;font:15px/1.5 Arial,sans-serif;color:#1c1c1c;background:#fff;overflow-wrap:break-word}img:not([width]):not([height]):not([style*="width"]){max-width:100%;height:auto}${pictures ? "" : 'img[src^="http"]{visibility:hidden}'}</style></head><body>`;
/** Where mail apps put the earlier messages under an answer, and the style that hides them until asked for. */
const EARLIER = /gmail_quote|yahoo_quoted|appendonsend|divRplyFwdMsg|<blockquote[^>]*type\s*=\s*["']?cite/i;
export const FOLD =
  "<style>.gmail_quote,.gmail_attr,.yahoo_quoted,.moz-cite-prefix,blockquote[type=cite],#appendonsend,#appendonsend~*,#divRplyFwdMsg,#divRplyFwdMsg~*{display:none!important}</style>";
/** Can the earlier messages in this email be hidden? A forwarded message is what the email is about, so it stays. */
export const folds = (html, quote) => !!quote && !/^-{2,}\s*forwarded/i.test(quote) && EARLIER.test(String(html || ""));
export const hasRemotePictures = (html) =>
  /<img\b[^>]*\ssrc\s*=\s*["']?\s*https:|url\(\s*["']?https?:/i.test(String(html || ""));

/** The words of an HTML email, for lists, the app and quoting. `plain` is core/email-send's plainText. */
export const wordsOf = (html, plain) =>
  plain(String(html || "").replace(/<(style|script|head|title)\b[\s\S]*?(<\/\1\s*>|$)/gi, ""))
    .replace(/&nbsp;|\u00a0/g, " ")
    .replace(/&#(\d+);/g, (_, n) => (n < 0x110000 ? String.fromCodePoint(n) : ""))
    .replace(/[\u200b-\u200d\ufeff\u00ad\u034f]/g, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** "https://u123.ct.sendgrid.net/ls/click?upn=…" → "u123.ct.sendgrid.net/ls/click…" when it is very long. */
export const shortLink = (url) =>
  url.length <= 70
    ? url
    : `${url
        .replace(/^https?:\/\/(www\.)?/i, "")
        .replace(/[?#].*$/, "")
        .slice(0, 45)}…`;

/** What the person wrote, and the earlier messages their mail app copied underneath. */
export function splitQuote(text) {
  const t = String(text || ""),
    cut = [
      /^On [^\n]{5,200}(\n[^\n]{0,200})?wrote:\s*$/m,
      /^-{2,}\s*(Original Message|Forwarded message)\s*-{2,}\s*$/im,
      /^_{10,}\s*\n\s*From:/m,
      /(^>[^\n]*(\n|$)){2,}/m,
    ]
      .map((re) => t.search(re))
      .filter((i) => i > 0);
  if (!cut.length) return { text: t.trim(), quote: "" };
  const i = Math.min(...cut);
  return t.slice(0, i).trim()
    ? { text: t.slice(0, i).trim(), quote: t.slice(i).trim() }
    : { text: t.trim(), quote: "" };
}
/** Web addresses say nothing in a list, so they are left out there. */
export const withoutLinks = (s) =>
  String(s || "")
    .replace(/:?\s*<?https?:\/\/\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim() || String(s || "");
export const previewOf = (text) => withoutLinks(splitQuote(text).text).replace(/\s+/g, " ").slice(0, 160);

const EMAIL = /^[^\s@<>(),;:"[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
/** "a@b.com, Musa <c@d.com>" → { list: ["a@b.com", "c@d.com"], bad: [] } */
export function readAddresses(input) {
  const list = [],
    bad = [];
  for (const part of (Array.isArray(input) ? input : String(input || "").split(/[,;\n]/)).map((x) =>
    String(x).trim()
  )) {
    if (!part) continue;
    const a = (/<([^<>]+)>\s*$/.exec(part)?.[1] || part).trim().toLowerCase();
    if (!EMAIL.test(a) || a.length > 200) bad.push(part);
    else if (!list.includes(a)) list.push(a);
  }
  return { list, bad };
}

/** The words of an email we send, for mail apps that show no design. */
export const composeText = ({ words, sign, quote, forwarded }) =>
  [
    words,
    `-- \n${sign.filter(Boolean).join("\n")}`,
    quote && `On ${quote.when}, ${quote.who} wrote:\n${quote.text.replace(/^/gm, "> ")}`,
    forwarded &&
      `---------- Forwarded message ----------\n${forwarded.rows.map(([a, b]) => `${a}: ${b}`).join("\n")}\n\n${forwarded.text}`,
  ]
    .filter(Boolean)
    .join("\n\n");

/** Cloudflare's refusals, in plain words. */
export function sendProblem(code) {
  return (
    {
      E_RECIPIENT_SUPPRESSED:
        "One of these addresses refused an earlier email from us, so Cloudflare has blocked it. Check the spelling, or ask for another address.",
      E_DAILY_LIMIT_EXCEEDED: "We have reached today’s limit for sending email. Try again tomorrow.",
      E_RATE_LIMIT_EXCEEDED: "Too many emails at once. Wait a minute and try again.",
      E_CONTENT_TOO_LARGE: "The attachments are too large to send by email.",
      E_VALIDATION_ERROR: "One of the addresses does not look right. Check the spelling.",
      E_SENDER_NOT_VERIFIED: "This address is not allowed to send yet.",
      E_ACCOUNT_SUSPENDED: "Cloudflare has paused our email. Check the Cloudflare account.",
    }[code] || "The email could not be sent. Please try again."
  );
}
