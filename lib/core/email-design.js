// How our emails look (DESIGN.md, "Emails"). Pure: a letter is plain data, letterHtml() turns it into the HTML.
//
// Mail apps treat dark mode in three ways, and every letter must look right in each:
//   - Apple Mail follows the dark colours we give in the <style> block.
//   - Gmail on Android and Outlook darken light areas and lighten dark words by themselves.
//   - Gmail on iPhone turns every colour round, so dark areas become light.
// So: the top is a picture (logo and colour baked in; pictures are never recoloured); the letter has no background of
// its own and sits on the mail app's; lines and borders are middle tones that show on white and on black; and words are
// never placed on a colour, except on the button, which carries a border so it is seen on any background.
import { esc } from "../format.js";

/** Colours of each division. accent/onAccent: small marks in the picture; button; edge: the button's border; dark: the
 *  colours for mail apps that let us choose them. */
export const LOOK = {
  group: {
    deep: "#1C1C1C",
    accent: "#7BA6C2",
    soft: "#D9D9D9",
    onAccent: "#1C1C1C",
    ink: "#1C1C1C",
    muted: "#5E5E5E",
    link: "#3A6C8E",
    button: "#1C1C1C",
    onButton: "#FAFAFA",
    edge: "#3A6C8E",
    dark: { ink: "#FAFAFA", muted: "#B4B4B4", link: "#7BA6C2", button: "#FAFAFA", onButton: "#1C1C1C" },
  },
  prints: {
    deep: "#003A4F",
    accent: "#7FD3E0",
    soft: "#C9EEF3",
    onAccent: "#003A4F",
    ink: "#003A4F",
    muted: "#4A6B76",
    link: "#007085",
    button: "#007C92",
    onButton: "#FFFFFF",
    edge: "#007C92",
    dark: { ink: "#FFFFFF", muted: "#B0C4CA", link: "#7FD3E0", button: "#007C92", onButton: "#FFFFFF" },
  },
  multimedia: {
    deep: "#183630",
    accent: "#DDB06A",
    soft: "#C3CFBC",
    onAccent: "#183630",
    ink: "#183630",
    muted: "#556A62",
    link: "#486055",
    button: "#183630",
    onButton: "#DDB06A",
    edge: "#B58A48",
    dark: { ink: "#F8F4EC", muted: "#ADB5A6", link: "#C3CFBC", button: "#DDB06A", onButton: "#183630" },
  },
  apparel: {
    deep: "#2F455C",
    accent: "#B89A7D",
    soft: "#DDD5CB",
    onAccent: "#18222E",
    ink: "#2F455C",
    muted: "#5F6F80",
    link: "#2F455C",
    button: "#2F455C",
    onButton: "#F8F8F8",
    edge: "#8C7D6E",
    dark: { ink: "#F8F8F8", muted: "#B5B8BB", link: "#BA9D80", button: "#B89A7D", onButton: "#18222E" },
  },
  aid: {
    deep: "#00412E",
    accent: "#96BF8A",
    soft: "#DDE6D8",
    onAccent: "#00412E",
    ink: "#00412E",
    muted: "#4C6F63",
    link: "#457B59",
    button: "#00412E",
    onButton: "#FFFFFF",
    edge: "#6E9A64",
    dark: { ink: "#FFFFFF", muted: "#B2BCB9", link: "#96BF8A", button: "#96BF8A", onButton: "#00412E" },
  },
};
const ALL = ["prints", "multimedia", "apparel", "aid"],
  GROUP = ["group"];
/** The pictures that exist, and for whom (scripts/email-pictures.mjs draws them). */
export const KINDS = {
  request: ALL,
  quote: ALL,
  invoice: ALL,
  ready: ALL,
  proof: ALL,
  message: ALL,
  signin: GROUP,
  confirm: GROUP,
  password: GROUP,
  privacy: GROUP,
  news: ["group", ...ALL],
  deadline: GROUP,
  thanks: ["aid"],
  welcome: GROUP,
  letter: ["group", ...ALL], // above an email a person writes
  mark: ["group", ...ALL], // beside their name
};

const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
/** Lines and borders: a middle tone, seen on white and on black. */
const LINE = "#8A979C";

const styles = (L) => `:root{color-scheme:light dark;supported-color-schemes:light dark}
body{margin:0;padding:0;-webkit-text-size-adjust:100%}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
@media (max-width:480px){.z-pad{padding-left:20px!important;padding-right:20px!important}.z-title{font-size:26px!important}.z-btn{width:100%!important}.z-btn a{display:block!important}}
@media (max-width:350px){.z-cell{white-space:normal!important}}
@media (prefers-color-scheme:dark){.z-ink{color:${L.dark.ink}!important}.z-muted{color:${L.dark.muted}!important}.z-link{color:${L.dark.link}!important}.z-btn{background-color:${L.dark.button}!important}.z-btn a{color:${L.dark.onButton}!important;border-color:${L.dark.button}!important}}`;

/** Text typed by a person, kept safe, with its line breaks. */
export const say = (t) => esc(t).replace(/\r?\n/g, "<br>");
/** A bold word or two inside a line. */
export const strong = (t) => `<strong style="font-weight:700">${esc(t)}</strong>`;

/**
 * letter: { division, kind, preview, title, text: [html], figure: { label, value, note }, items: [[name, amount]],
 *   rows: [[label, value]], quote (HTML: someone's own words), steps: [text], button: { href, label }, second: { href, label }, note, why }.
 * `text`, `note` and `why` are HTML (use say/strong for anything a person typed); everything else is plain words.
 * contact: { name, legal, rc, address, phones, email, web, site, pictures }
 */
export function letterHtml(letter, contact) {
  const L = LOOK[letter.division] || LOOK.group,
    slug = LOOK[letter.division] ? letter.division : "group";
  const p = (html, extra = "") =>
    `<p class="z-ink" style="margin:0 0 14px;font-size:16px;line-height:1.55;color:${L.ink};${extra}">${html}</p>`;
  const row = (inner, pad) => `<tr><td class="z-pad" style="padding:${pad};font-family:${FONT}">${inner}</td></tr>`;
  const cell = (html, o = {}) =>
    `<td class="z-cell ${o.muted ? "z-muted" : "z-ink"}" ${o.right ? 'align="right"' : ""}${o.wide ? 'width="75%"' : ""} valign="top" style="padding:11px 0;${o.first ? "" : `border-top:1px solid ${LINE}55;`}font-size:${o.size || 15}px;line-height:1.4;color:${o.muted ? L.muted : L.ink};${o.bold ? "font-weight:700;" : ""}${o.right ? "padding-left:16px;" : ""}${o.nowrap ? "white-space:nowrap;" : ""}">${html}</td>`;
  const table = (rows) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table>`;
  const box = (html, top = 8) =>
    row(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${LINE};border-radius:16px;border-collapse:separate"><tr><td style="padding:${top}px 18px 8px;font-family:${FONT}">${html}</td></tr></table>`,
      "6px 32px 18px"
    );

  const parts = [];
  parts.push(
    row(
      `<h1 class="z-title z-ink" style="margin:0 0 12px;font-size:30px;line-height:1.15;letter-spacing:-0.03em;font-weight:700;color:${L.ink}">${esc(letter.title)}</h1>${(letter.text || []).map((t) => p(t)).join("")}`,
      "28px 32px 4px"
    )
  );
  const f = letter.figure,
    items = letter.items || [],
    facts = letter.rows || [];
  if (f || items.length || facts.length) {
    const goods = items.map(
        ([a, b], i) =>
          `<tr>${cell(esc(a), { wide: true, first: !f && !i })}${cell(esc(b), { right: true, nowrap: true, first: !f && !i })}</tr>`
      ),
      about = facts.map(
        ([a, b], i) =>
          `<tr>${cell(esc(a), { muted: true, nowrap: a.length < 15, first: !f && !items.length && !i })}${cell(esc(b), { right: true, bold: true, nowrap: String(b).length < 18, first: !f && !items.length && !i })}</tr>`
      );
    parts.push(
      box(
        (f
          ? `<p class="z-muted" style="margin:0;font-size:14px;line-height:1.4;color:${L.muted}">${esc(f.label)}</p><p class="z-ink" style="margin:2px 0 ${goods.length || about.length ? 14 : 8}px;font-size:36px;line-height:1.15;letter-spacing:-0.03em;font-weight:700;color:${L.ink}">${esc(f.value)}</p>`
          : "") +
          (goods.length ? table(goods) : "") +
          (about.length ? table(about) : ""),
        f ? 18 : 8
      )
    );
  }
  if (letter.quote)
    parts.push(
      row(
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="z-ink" style="border-left:4px solid ${L.edge};padding:4px 0 4px 16px;font-family:${FONT};font-size:17px;line-height:1.55;color:${L.ink}">${letter.quote}</td></tr></table>`,
        "4px 32px 22px"
      )
    );
  if (letter.steps?.length)
    parts.push(
      row(
        table(
          letter.steps.map(
            (s, i) =>
              `<tr><td width="38" valign="top" style="padding:0 0 12px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="z-link" width="24" height="24" align="center" style="border:1.5px solid ${L.edge};border-radius:14px;font-size:13px;line-height:24px;font-weight:700;color:${L.link};font-family:${FONT}">${i + 1}</td></tr></table></td><td class="z-ink" valign="top" style="padding:2px 0 12px;font-size:15px;line-height:1.5;color:${L.ink};font-family:${FONT}">${esc(s)}</td></tr>`
          )
        ),
        "4px 32px 8px"
      )
    );
  if (letter.button)
    parts.push(
      row(
        `<table role="presentation" class="z-btn" cellpadding="0" cellspacing="0" border="0" bgcolor="${L.button}" style="background-color:${L.button};border-radius:28px;border-collapse:separate"><tr><td align="center" style="border-radius:28px"><a href="${esc(letter.button.href)}" style="display:inline-block;padding:15px 34px;border:1.5px solid ${L.edge};border-radius:28px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:600;text-align:center;text-decoration:none;color:${L.onButton}">${esc(letter.button.label)}</a></td></tr></table>${
          letter.second
            ? `<p style="margin:16px 0 0;font-size:15px;line-height:1.5"><a class="z-link" href="${esc(letter.second.href)}" style="color:${L.link};font-weight:600;text-decoration:underline">${esc(letter.second.label)}</a></p>`
            : ""
        }`,
        "4px 32px 22px"
      )
    );
  const small = (html, extra = "") =>
    `<p class="z-muted" style="margin:0 0 8px;font-size:13px;line-height:1.55;color:${L.muted};${extra}">${html}</p>`;
  if (letter.note) parts.push(row(small(letter.note, "font-size:14px"), "0 32px 10px"));

  const link = (href, label) =>
    `<a class="z-link" href="${esc(href)}" style="color:${L.link};text-decoration:none;font-weight:600">${esc(label)}</a>`;
  const c = contact;
  const foot = row(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid ${LINE};padding-top:18px;font-family:${FONT}">${
      small(
        `<strong class="z-ink" style="color:${L.ink};font-size:14px">${esc(c.name)}</strong><br>${link(`mailto:${c.email}`, c.email)}<br>${link(`https://${c.web}`, c.web)}<br>${c.phones.map((n) => link(`tel:+234${n.slice(1)}`, n)).join(" &nbsp;·&nbsp; ")}`
      ) +
      small(esc(c.address)) +
      small(
        `${esc(slug === "group" ? `${c.legal}, ${c.rc}.` : `${c.name} is a division of ${c.legal}, ${c.rc}.`)} ${letter.why || ""}`
      )
    }</td></tr></table>`,
    "14px 32px 28px"
  );
  // Shown beside the subject in the inbox; the blanks keep the letter's first words from following it.
  const preview = letter.preview
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(letter.preview)}${"&#847;&zwnj;&nbsp;".repeat(60)}</div>`
    : "";
  return `<!DOCTYPE html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><meta name="format-detection" content="telephone=no,date=no,address=no"><title>${esc(letter.title)}</title><style>${styles(L)}</style></head><body class="body" style="margin:0;padding:0">${preview}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:12px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;text-align:left"><tr><td><a href="https://${esc(c.web)}" style="text-decoration:none"><img src="${esc(c.pictures)}/${slug}-${letter.kind}.png" width="600" alt="${esc(c.name)}" style="display:block;width:100%;height:auto;border:0;border-radius:20px;background-color:${L.deep};color:#FFFFFF;font:700 22px/2.4 ${FONT};text-align:center"></a></td></tr>${parts.join("")}${foot}</table></td></tr></table></body></html>`;
}

/** Lays out what a person wrote (cleanBody's HTML): mail apps drop style sheets, so each part carries its own style. */
const written = (html, L) =>
  html
    .replace(/<p>/g, '<p style="margin:0">')
    .replace(/<(ul|ol)>/g, '<$1 style="margin:6px 0 10px;padding-left:24px">')
    .replace(/<li>/g, '<li style="margin:0 0 4px">')
    .replace(
      /<blockquote>/g,
      `<blockquote style="margin:8px 0;padding:2px 0 2px 14px;border-left:4px solid ${L.edge}">`
    )
    .replace(/<a /g, `<a class="z-link" style="color:${L.link};font-weight:600;text-decoration:underline" `)
    .replace(/<img /g, '<img alt="" style="display:block;max-width:100%;height:auto;margin:8px 0;border-radius:12px" ');

/**
 * An email a person writes in the admin (approved 29 Dec 2026). A new one has the division's picture on top; an answer
 * (`reply`) has only the card with their name, so a long conversation stays easy to read.
 * m: { division, body: cleanBody's HTML, person: { name, role, email, phone }, reply,
 *   quote: { when, who, text }, forwarded: { rows: [[label, value]], html } }. `contact` as for letterHtml.
 */
export function personalHtml(m, contact) {
  const slug = LOOK[m.division] ? m.division : "group",
    L = LOOK[slug],
    c = contact,
    p = m.person;
  const row = (inner, pad) => `<tr><td class="z-pad" style="padding:${pad};font-family:${FONT}">${inner}</td></tr>`;
  const link = (href, label, size) =>
    `<a class="z-link" href="${esc(href)}" style="color:${L.link};text-decoration:none;font-weight:600;font-size:${size}px">${esc(label)}</a>`;
  const small = (html) =>
    `<p class="z-muted" style="margin:0 0 4px;font-size:13px;line-height:1.55;color:${L.muted}">${html}</p>`;
  const card = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${LINE};border-radius:16px;border-collapse:separate"><tr><td class="z-mark" width="96" valign="top" style="padding:12px 0 12px 12px"><img src="${esc(c.pictures)}/${slug}-mark.png" width="96" height="96" alt="" style="display:block;border:0;border-radius:10px;background-color:${L.deep}"></td><td class="z-who" valign="middle" style="padding:12px 12px 12px 18px;font-family:${FONT}"><p class="z-ink" style="margin:0;font-size:18px;line-height:1.25;font-weight:700;letter-spacing:-0.02em;color:${L.ink}">${esc(p.name)}</p>${
    p.role
      ? `<p class="z-muted" style="margin:2px 0 7px;font-size:14px;line-height:1.35;color:${L.muted}">${esc(p.role)}</p>`
      : ""
  }<p style="margin:0;font-size:14px;line-height:1.5">${link(`mailto:${p.email}`, p.email, 14)}${
    p.phone ? `<br>${link(`tel:+234${p.phone.slice(1)}`, p.phone, 14)}` : ""
  }</p></td></tr></table>`;
  const foot = m.reply
    ? small(`${esc(c.name)} &nbsp;&middot;&nbsp; ${link(`https://${c.web}`, c.web, 13)}`)
    : small(link(`https://${c.web}`, c.web, 13)) +
      small(esc(c.address)) +
      small(esc(slug === "group" ? `${c.legal}, ${c.rc}.` : `${c.name} is a division of ${c.legal}, ${c.rc}.`));
  const old = m.quote
    ? `<div class="gmail_quote"><p class="z-muted" style="margin:0 0 8px;font-size:14px;line-height:1.5;color:${L.muted}">On ${esc(m.quote.when)}, ${esc(m.quote.who)} wrote:</p><blockquote class="gmail_quote z-muted" style="margin:0;padding-left:14px;border-left:3px solid ${LINE};font-size:14px;line-height:1.55;color:${L.muted}">${say(m.quote.text)}</blockquote></div>`
    : "";
  const sent = m.forwarded
    ? `<div style="border-top:1px solid ${LINE};padding-top:16px"><p class="z-muted" style="margin:0 0 14px;font-size:14px;line-height:1.6;color:${L.muted}"><strong>Forwarded message</strong>${m.forwarded.rows
        .map(([a, b]) => `<br>${esc(a)}: ${esc(b)}`)
        .join("")}</p></div>${m.forwarded.html}`
    : "";
  const top = m.reply
    ? ""
    : `<tr><td><a href="https://${esc(c.web)}" style="text-decoration:none"><img src="${esc(c.pictures)}/${slug}-letter.png" width="600" alt="${esc(c.name)}" style="display:block;width:100%;height:auto;border:0;border-radius:20px;background-color:${L.deep};color:#FFFFFF;font:700 22px/2.4 ${FONT};text-align:center"></a></td></tr>`;
  const own = `@media (max-width:480px){.z-mark{width:72px!important}.z-mark img{width:72px!important;height:72px!important}.z-who{padding-left:14px!important}.z-who a{font-size:13px!important}}`;
  return `<!DOCTYPE html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(p.name)}</title><style>${styles(L)}${own}</style></head><body class="body" style="margin:0;padding:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:12px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;text-align:left">${top}${row(`<div class="z-ink" style="font-size:16px;line-height:1.6;color:${L.ink}">${written(m.body, L)}</div>`, m.reply ? "4px 32px 18px" : "26px 32px 20px")}${row(card, "0 32px 16px")}${row(foot, "0 32px 16px")}${old ? row(old, "4px 32px 20px") : ""}</table></td></tr></table>${sent ? `<div style="max-width:760px;margin:0 auto;padding:0 24px 24px;font-family:${FONT}">${sent}</div>` : ""}</body></html>`;
}
