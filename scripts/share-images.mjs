// Draws the pictures shown when one of our links is shared on WhatsApp, Facebook, LinkedIn, X and the like, into
// public/share/. Run by hand after changing a word, a photo or a logo, then commit the pictures:
//   node scripts/share-images.mjs        (needs Playwright with Chromium on your computer)
// They are plain files on purpose. The old picture was drawn by the website when asked for, which failed on Cloudflare,
// so shared links showed no picture at all. WhatsApp wants a JPG or PNG under 600 KB; these aim for under 200 KB.
// WhatsApp and Facebook keep a picture by its address: after changing one, raise VERSION in lib/core/share.js.
import { mkdir, readFile, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { SHARE_CARDS } from "../lib/core/share.js";
import { imageSrc } from "../lib/images.js";

const { chromium } = createRequire(import.meta.url)("playwright");
const COLOURS = {
  group: { band: "#1C1C1C", on: "#FAFAFA", accent: "#7BA6C2" },
  prints: { band: "#003A4F", on: "#FFFFFF", accent: "#D7FCFF" },
  multimedia: { band: "#183630", on: "#F8F4EC", accent: "#DDB06A" },
  apparel: { band: "#2F455C", on: "#F8F8F8", accent: "#B89A7D" },
  aid: { band: "#00412E", on: "#FFFFFF", accent: "#96BF8A" },
};
const data = async (file, type) => `data:${type};base64,${(await readFile(file)).toString("base64")}`;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** The logo for a dark background: its letters (drawn first) light, its line and the division's name in the accent. */
async function logo(world, c) {
  let n = 0;
  return (await readFile(`public/brand/logo-${world}.svg`, "utf8")).replace(
    /fill="#\w+"/g,
    () => `fill="${n++ ? c.accent : c.on}"`
  );
}
const pattern = `data:image/svg+xml;base64,${Buffer.from(
  (await readFile("public/brand/pattern.svg", "utf8")).replace(
    /fill="#\w+" fill-opacity="[\d.]+"/g,
    'fill="#FAFAFA" fill-opacity=".16"'
  )
).toString("base64")}`;
const font = await data("public/fonts/Inter-Variable.woff2", "font/woff2");

async function page(card) {
  const c = COLOURS[card.world],
    size = card.title.length > 46 ? 52 : card.title.length > 30 ? 60 : 72;
  const side = card.photo
    ? `<img class="side" style="object-position:${card.at || "center"}" src="${await data(`public${imageSrc(card.photo)}`, "image/webp")}">`
    : `<div class="side pattern"></div>`;
  return `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Inter;src:url(${font}) format("woff2");font-weight:100 900}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;display:flex;background:${c.band};color:${c.on};font-family:Inter;overflow:hidden}
.text{width:640px;padding:64px 48px 60px 64px;display:flex;flex-direction:column}
.text svg{height:92px;width:auto;align-self:flex-start;display:block}
h1{margin-top:auto;font-size:${size}px;line-height:1.08;letter-spacing:-.035em;font-weight:700;text-wrap:balance}
p{margin-top:22px;font-size:29px;line-height:1.35;color:${c.accent};font-weight:500;text-wrap:balance}
.side{width:560px;height:630px;object-fit:cover;display:block}
.pattern{background:#3A6C8E url("${pattern}") center/cover}</style><div class="text">${await logo(card.world, c)}<h1>${esc(card.title)}</h1><p>${esc(card.sub)}</p></div>${side}`;
}

await mkdir("public/share", { recursive: true });
const browser = await chromium.launch();
await Promise.all(
  Object.entries(SHARE_CARDS).map(async ([name, card]) => {
    const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await tab.setContent(await page(card));
    await tab.evaluate(() => document.fonts.ready);
    const path = `public/share/${name}.jpg`;
    await tab.screenshot({ path, type: "jpeg", quality: 84 });
    console.log(path, Math.round((await stat(path)).size / 1024), "KB");
  })
);
await browser.close();
