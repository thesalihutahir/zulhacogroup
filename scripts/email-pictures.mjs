// Draws the pictures at the top of our emails: public/brand/email/<division>-<kind>.png, 1200 x 420 (shown at 600 x 210).
// They are pictures, with the logo and its colour baked in, because no mail app recolours a picture in dark mode.
// Run only after changing a drawing or a logo: node scripts/email-pictures.mjs [kind]. Needs Playwright.
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { KINDS, LOOK } from "../lib/core/email-design.js";
const need = createRequire(import.meta.url),
  { chromium } = need("playwright"),
  sharp = need("sharp");

const at = (p) => new URL(`../${p}`, import.meta.url);
const mark = readFileSync(at("public/brand/symbol.svg"), "utf8").replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, "");
/** The division's logo in white, its own name in the accent. */
function logo(slug, L) {
  let n = 0;
  return readFileSync(at(`public/brand/logo-${slug}.svg`), "utf8").replace(/fill="#[0-9A-Fa-f]{6}"/g, () =>
    n++ ? `fill="${L.accent}"` : 'fill="#FFFFFF"'
  );
}

/* Each drawing stands in a 320 x 210 space. p: paper white, a: accent, d: deep, s: the paper's grey lines. */
const lines = (c, ...rows) =>
  rows
    .map(([x, y, w, h = 6]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${c}"/>`)
    .join("");
const badge = (c, x, y, path, r = 25) =>
  `<circle cx="${x}" cy="${y}" r="${r + 5}" fill="${c.d}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c.a}"/><g transform="translate(${x} ${y})" fill="none" stroke="${c.on}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${path}</g>`;
const TICK = '<path d="M-10 1L-3 8L11 -7"/>';
const sheet = (c, inner, turn = 7) =>
  `<g transform="rotate(${turn} 170 120)"><rect x="112" y="34" width="122" height="200" rx="10" fill="${c.a}" opacity=".45" transform="rotate(-9 172 130)"/><rect x="110" y="30" width="126" height="210" rx="10" fill="#fff"/>${inner}</g>`;
const DRAW = {
  request: (c) =>
    sheet(
      c,
      lines(c.d, [126, 48, 54, 9]) +
        [0, 1, 2]
          .map(
            (i) =>
              `<rect x="126" y="${76 + i * 30}" width="17" height="17" rx="5" fill="${i < 2 ? c.a : c.s}"/>${lines(c.s, [152, 81 + i * 30, 66 - i * 9, 7])}`
          )
          .join("")
    ) + badge(c, 246, 150, TICK),
  quote: (c) =>
    sheet(
      c,
      lines(c.d, [126, 48, 60, 9]) +
        lines(c.s, [126, 74, 58], [202, 74, 20], [126, 92, 46], [202, 92, 20], [126, 110, 52], [202, 110, 20]) +
        `<rect x="126" y="130" width="96" height="26" rx="6" fill="${c.d}"/>` +
        lines("#fff", [135, 140, 24], [186, 140, 27])
    ) +
    `<g transform="translate(250 72) rotate(14)"><path d="M-30 -16H14L32 0L14 16H-30A6 6 0 0 1 -36 10V-10A6 6 0 0 1 -30 -16Z" fill="${c.a}" stroke="${c.d}" stroke-width="5"/><circle cx="15" cy="0" r="4" fill="${c.d}"/><path d="M-20 -6V7M-8 -6V7M-20 -6L-8 7M-25 -2H-3M-25 3H-3" stroke="${c.on}" stroke-width="2.6" stroke-linecap="round" fill="none"/></g>`,
  invoice: (c) =>
    sheet(
      c,
      `<rect x="110" y="30" width="126" height="44" rx="10" fill="${c.a}"/>` +
        `<g transform="translate(135 52)"><path d="M-6 -9V9M6 -9V9M-6 -9L6 9M-11 -3H11M-11 3H11" stroke="${c.on}" stroke-width="3" stroke-linecap="round" fill="none"/></g>` +
        lines(c.on, [160, 49, 54, 7]) +
        lines(c.s, [126, 92, 58], [202, 92, 20], [126, 110, 46], [202, 110, 20]) +
        `<rect x="126" y="130" width="96" height="26" rx="6" fill="${c.d}"/>` +
        lines("#fff", [135, 140, 24], [186, 140, 27])
    ),
  ready: (c) =>
    `<g transform="translate(176 122)"><path d="M0 -78L82 -42V44L0 82L-82 44V-42Z" fill="#fff"/><path d="M0 -4L82 -42V44L0 82Z" fill="${c.s}"/><path d="M0 -78L82 -42L0 -4L-82 -42Z" fill="${c.a}"/><path d="M-41 -60L41 -23V8L25 1V-16L-57 -53Z" fill="${c.d}"/>${lines(c.d, [-66, 22, 0, 0])}<path d="M-66 14L-34 29M-66 28L-46 37" stroke="${c.d}" stroke-width="6" stroke-linecap="round"/></g>` +
    badge(c, 252, 158, TICK),
  proof: (c) =>
    `<g transform="rotate(-6 176 118)"><path d="M88 46V30M72 62H88M264 46V30M280 62H264M88 178V194M72 162H88M264 178V194M280 162H264" stroke="${c.a}" stroke-width="4" stroke-linecap="round"/><rect x="94" y="52" width="164" height="118" rx="8" fill="#fff"/><path d="M94 150L142 102L176 136L204 112L258 158V162A8 8 0 0 1 250 170H102A8 8 0 0 1 94 162Z" fill="${c.s}"/><path d="M94 150L142 102L176 136L142 170H102A8 8 0 0 1 94 162Z" fill="${c.a}"/><circle cx="222" cy="84" r="14" fill="${c.a}"/></g>` +
    badge(
      c,
      262,
      160,
      '<path d="M-13 0C-7 -10 7 -10 13 0C7 10 -7 10 -13 0Z" stroke-width="4"/><circle r="3.4" fill="currentColor" stroke-width="3"/>'
    ),
  message: (c) =>
    `<path d="M112 38H226A16 16 0 0 1 242 54V104A16 16 0 0 1 226 120H146L118 142V120H112A16 16 0 0 1 96 104V54A16 16 0 0 1 112 38Z" fill="#fff"/>${lines(c.s, [116, 60, 102, 8], [116, 78, 84, 8], [116, 96, 46, 8])}<path d="M196 104H262A16 16 0 0 1 278 120V150A16 16 0 0 1 262 166H256V186L232 166H196A16 16 0 0 1 180 150V120A16 16 0 0 1 196 104Z" fill="${c.a}" stroke="${c.d}" stroke-width="6"/>${[209, 229, 249].map((x) => `<circle cx="${x}" cy="135" r="5.5" fill="${c.on}"/>`).join("")}`,
  signin: (c) =>
    `<rect x="118" y="14" width="116" height="220" rx="20" fill="#fff"/><rect x="127" y="24" width="98" height="210" rx="12" fill="${c.s}" opacity=".55"/><circle cx="176" cy="76" r="22" fill="${c.d}"/><path d="M176 65a8 8 0 0 1 0 16a8 8 0 0 1 0-16M161 95c2-9 28-9 30 0" fill="#fff"/><rect x="140" y="112" width="72" height="13" rx="6.5" fill="#fff"/><rect x="140" y="132" width="72" height="17" rx="8.5" fill="${c.d}"/>` +
    badge(c, 238, 142, '<path d="M-11 0H10M2 -9L11 0L2 9"/>'),
  confirm: (c) =>
    `<path d="M96 84L176 28L256 84V182A12 12 0 0 1 244 194H108A12 12 0 0 1 96 182Z" fill="${c.a}"/><rect x="114" y="46" width="124" height="120" rx="8" fill="#fff"/>${lines(c.d, [130, 64, 50, 8])}${lines(c.s, [130, 82, 92, 7], [130, 97, 76, 7])}<path d="M96 90L176 142L256 90V182A12 12 0 0 1 244 194H108A12 12 0 0 1 96 182Z" fill="${c.s}"/><path d="M99 190L160 131L176 142L192 131L253 190" fill="#fff"/>` +
    badge(c, 254, 86, TICK),
  password: (c) =>
    `<path d="M138 98V74A38 38 0 0 1 214 74V98" fill="none" stroke="${c.a}" stroke-width="15"/><rect x="112" y="92" width="128" height="104" rx="18" fill="#fff"/><circle cx="176" cy="136" r="13" fill="${c.d}"/><path d="M176 140V164" stroke="${c.d}" stroke-width="11" stroke-linecap="round"/>` +
    badge(c, 246, 92, '<path d="M10 -4A11 11 0 1 0 10 6M11 -13V-3H1" stroke-width="4.5"/>'),
  privacy: (c) =>
    `<path d="M176 24L250 48V108C250 156 214 186 176 200C138 186 102 156 102 108V48Z" fill="#fff"/><path d="M176 24L250 48V108C250 156 214 186 176 200Z" fill="${c.s}"/><path d="M146 112L168 134L210 90" fill="none" stroke="${c.d}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`,
  news: (c) =>
    `<path d="M128 84L224 38A7 7 0 0 1 234 44V168A7 7 0 0 1 224 174L128 128Z" fill="#fff"/><path d="M118 82H140V130H118A24 24 0 0 1 118 82Z" fill="${c.a}"/><path d="M132 130H158L168 178A7 7 0 0 1 161 186H147A7 7 0 0 1 140 180Z" fill="${c.s}"/><path d="M252 80L270 68M256 106H278M252 132L270 144" stroke="${c.a}" stroke-width="8" stroke-linecap="round"/>`,
  deadline: (c) =>
    `<g transform="rotate(5 176 118)"><rect x="102" y="46" width="148" height="142" rx="14" fill="#fff"/><path d="M102 82V60A14 14 0 0 1 116 46H236A14 14 0 0 1 250 60V82Z" fill="${c.a}"/><path d="M138 34V58M214 34V58" stroke="${c.s}" stroke-width="9" stroke-linecap="round"/>${[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((i) => `<rect x="${118 + i * 31}" y="${96 + r * 29}" width="20" height="18" rx="5" fill="${r === 1 && i === 2 ? c.d : c.s}"/>`)).join("")}</g>` +
    badge(c, 252, 158, '<path d="M0 -11V2M0 11V11.1"/>'),
  thanks: (c) =>
    `<path d="M176 190C120 150 98 122 98 90A40 40 0 0 1 176 72A40 40 0 0 1 254 90C254 122 232 150 176 190Z" fill="#fff"/><path d="M176 190V72A40 40 0 0 1 254 90C254 122 232 150 176 190Z" fill="${c.s}"/><path d="M146 108L168 130L208 88" fill="none" stroke="${c.d}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`,
  welcome: (c) =>
    `<rect x="118" y="52" width="116" height="150" rx="14" fill="#fff"/><path d="M160 14L176 52L192 14" fill="none" stroke="${c.a}" stroke-width="10" stroke-linejoin="round"/><rect x="158" y="46" width="36" height="14" rx="7" fill="${c.a}"/><circle cx="176" cy="102" r="23" fill="${c.s}"/><circle cx="176" cy="96" r="9" fill="${c.d}"/><path d="M160 118C162 106 190 106 192 118A23 23 0 0 1 160 118Z" fill="${c.d}"/>${lines(c.d, [142, 142, 68, 9])}${lines(c.s, [152, 160, 48, 7])}` +
    badge(c, 240, 162, TICK),
};

function page(slug, kind) {
  const L = LOOK[slug],
    c = { a: L.accent, d: L.deep, s: L.soft, on: L.onAccent };
  return `<style>*{margin:0}body{width:600px;height:210px;overflow:hidden;background:${L.deep};position:relative}
.p{position:absolute;inset:0;opacity:.045;-webkit-mask:linear-gradient(90deg,#0004,#000)}.w{position:absolute;right:0;top:0}.l{position:absolute;left:28px;top:0;height:210px;display:flex;align-items:center}.l svg{height:74px;width:auto}
.i{position:absolute;right:-8px;top:0}</style>
<svg class="p" viewBox="0 0 600 210">${[...Array(28)].map((_, i) => `<svg x="${(i % 7) * 96 - 20 + (i > 6 && i < 14) * 40 + (i > 20) * 40}" y="${Math.floor(i / 7) * 58 - 10}" width="74" height="43" viewBox="0 0 1000 580"><g fill="#fff" color="#fff">${mark.replace(/fill="[^"]*"/g, 'fill="#fff"')}</g></svg>`).join("")}</svg>
<svg class="w" width="300" height="210" viewBox="0 0 300 210"><path d="M96 0C150 44 206 84 262 122C268 126 273 125 277 119C284 108 292 98 300 88V0Z" fill="${L.accent}" opacity=".2"/><path d="M170 0C196 20 224 39 252 57C255 59 258 58 260 55C272 36 285 18 300 3V0Z" fill="${L.accent}" opacity=".28"/></svg>
<div style="position:absolute;left:0;right:0;bottom:0;height:6px;background:${L.accent}"></div>
<div class="l">${logo(slug, L)}</div><svg class="i" width="320" height="210" viewBox="0 0 320 210" color="${L.onAccent}">${DRAW[kind](c)}</svg>`;
}

/** Above an email a person writes: the logo, and our mark large on the right. No drawing, so it suits any message. */
const white = mark.replace(/fill="[^"]*"/g, 'fill="currentColor"');
const big = (color, style) =>
  `<svg viewBox="0 0 1000 580" style="position:absolute;color:${color};${style}">${white}</svg>`;
const letter = (
  slug,
  L
) => `<style>*{margin:0}body{width:600px;height:150px;overflow:hidden;background:${L.deep};position:relative}.l{position:absolute;left:28px;top:0;height:146px;display:flex;align-items:center}.l svg{height:66px;width:auto}</style>
<svg style="position:absolute;right:0;top:0" width="330" height="150" viewBox="0 0 300 136"><path d="M60 0C120 44 190 84 252 118C260 122 267 121 272 114C281 102 290 92 300 82V0Z" fill="${L.accent}" opacity=".16"/><path d="M150 0C180 20 214 39 246 55C250 57 254 56 257 52C270 34 284 17 300 3V0Z" fill="${L.accent}" opacity=".26"/></svg>
${big(L.accent, "right:-34px;top:34px;width:236px;height:137px;opacity:.95")}<div style="position:absolute;left:0;right:0;bottom:0;height:6px;background:${L.accent}"></div><div class="l">${logo(slug, L)}</div>`;
/** Beside their name, in every email they write. */
const badgeOf = (
  slug,
  L
) => `<style>*{margin:0}body{width:96px;height:96px;overflow:hidden;background:${L.deep};position:relative}</style>
<svg style="position:absolute;right:0;top:0" width="96" height="60" viewBox="0 0 300 190"><path d="M60 0C120 44 190 84 252 118C260 122 267 121 272 114C281 102 290 92 300 82V0Z" fill="${L.accent}" opacity=".28"/></svg>
${big("#fff", "left:15px;top:27px;width:66px;height:38px")}<div style="position:absolute;left:0;right:0;bottom:0;height:5px;background:${L.accent}"></div>`;
const OWN = { letter: [letter, 600, 150], mark: [badgeOf, 96, 96] };

mkdirSync(at("public/brand/email/"), { recursive: true });
const browser = await chromium.launch(),
  tab = await browser.newPage({ viewport: { width: 600, height: 210 }, deviceScaleFactor: 2 });
for (const [kind, worlds] of Object.entries(KINDS)) {
  if (process.argv[2] && process.argv[2] !== kind) continue;
  const [draw, width, height] = OWN[kind] || [null, 600, 210];
  await tab.setViewportSize({ width, height });
  for (const slug of worlds) {
    await tab.setContent(draw ? draw(slug, LOOK[slug]) : page(slug, kind));
    await sharp(await tab.screenshot())
      .png({ palette: true, colours: 96, effort: 10, dither: 0 })
      .toFile(at(`public/brand/email/${slug}-${kind}.png`).pathname);
  }
}
await browser.close();
