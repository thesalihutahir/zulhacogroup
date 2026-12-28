// Makes lib/papers/assets/art.js: the logos and the letterhead pattern as PDF drawing commands, squeezed once here so
// that no paper has to work them out again. Run after a logo changes: node scripts/papers/art.mjs
import fs from "fs";
import zlib from "zlib";

const r = (n) => String(Math.round(n * 100) / 100);
/** An SVG path (absolute M L H V C Q Z, as our logos use) as PDF commands, through the matrix m. */
function ops(d, m) {
  const p = (x, y) => `${r(m[0] * x + m[2] * y + m[4])} ${r(m[1] * x + m[3] * y + m[5])}`;
  let x = 0,
    y = 0,
    out = "";
  for (const [, c, rest] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const n = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number),
      size = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, Z: 0 }[c];
    if (size === undefined) throw new Error(`Path command ${c} is not supported`);
    if (!size) {
      out += "h\n";
      continue;
    }
    for (let i = 0; i < n.length; i += size) {
      const a = n.slice(i, i + size);
      if (c === "C") out += `${p(a[0], a[1])} ${p(a[2], a[3])} ${p(a[4], a[5])} c\n`;
      else if (c === "Q")
        out += `${p(x + (2 / 3) * (a[0] - x), y + (2 / 3) * (a[1] - y))} ${p(a[2] + (2 / 3) * (a[0] - a[2]), a[3] + (2 / 3) * (a[1] - a[3]))} ${p(a[2], a[3])} c\n`;
      if (c === "H") x = a[0];
      else if (c === "V") y = a[0];
      else [x, y] = a.slice(-2);
      if (c === "H" || c === "V" || c === "L" || c === "M") out += `${p(x, y)} ${c === "M" && !i ? "m" : "l"}\n`;
    }
  }
  return out;
}
const pack = (s) => zlib.deflateSync(Buffer.from(s, "latin1"), { level: 9 }).toString("base64");
const rgb = (hex) => [1, 3, 5].map((i) => r(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");

/** A logo: every group has one fill, every path at most a translate. `black` draws all of it in black. */
function logo(file, black) {
  const s = fs.readFileSync(file, "utf8").replace(/<metadata>[\s\S]*<\/metadata>/, ""),
    [, w, h] = s.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
  let out = black ? "0 g\n" : "";
  for (const part of s.split(/(?=<g fill=)/).slice(1)) {
    if (!black) out += `${rgb(part.match(/fill="(#\w{6})"/)[1])} rg\n`;
    for (const [tag] of part.matchAll(/<path[^>]*>/g)) {
      const t = tag.match(/translate\((-?[\d.]+)[ ,]+(-?[\d.]+)\)/);
      out += ops(tag.match(/ d="([^"]+)"/)[1], [1, 0, 0, -1, t ? +t[1] : 0, h - (t ? +t[2] : 0)]) + "f\n";
    }
  }
  return { w, h, data: pack(out) };
}
/** The pattern, cut to the page; its colour and faintness are set where it is drawn. */
function pattern(file) {
  const s = fs.readFileSync(file, "utf8"),
    [, w, h] = s.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number),
    d = s.match(/ d="([^"]+)"/)[1];
  const tiles = [...s.matchAll(/<use href="#p" x="(-?[\d.]+)" y="(-?[\d.]+)"/g)].map((m) => [+m[1], +m[2]]);
  const t = s.match(/translate\((-?[\d.]+) (-?[\d.]+)\) rotate\((-?[\d.]+)\) scale\(([\d.]+)\)/);
  let out = "";
  for (const [ux, uy] of tiles.length ? tiles : [[0, 0]]) {
    const [tx, ty, a, k] = t ? [+t[1], +t[2], (+t[3] * Math.PI) / 180, +t[4]] : [0, 0, 0, 1],
      c = Math.cos(a) * k,
      n = Math.sin(a) * k;
    const m = [c, -n, -n, -c, c * ux - n * uy + tx, h - (n * ux + c * uy + ty)];
    // Each closed shape on its own, so the ones outside the page are left out.
    for (const shape of ops(d, m).split("h\n")) {
      if (!shape.trim()) continue;
      const v = shape.match(/-?[\d.]+/g).map(Number),
        xs = v.filter((_, i) => i % 2 === 0),
        ys = v.filter((_, i) => i % 2);
      if (Math.max(...xs) > 0 && Math.min(...xs) < w && Math.max(...ys) > 0 && Math.min(...ys) < h)
        out += shape + "h\n";
    }
  }
  return { w, h, data: pack(out + "f\n") };
}
const DIVS = ["prints", "multimedia", "apparel", "aid"];
const art = {
  logo: { company: logo("scripts/papers/logo-company.svg") },
  black: { company: logo("public/brand/logo-group-stacked.svg", true) },
  pattern: {
    upright: pattern("scripts/papers/pattern-upright.svg"),
    sideways: pattern("scripts/papers/pattern-sideways.svg"),
  },
};
for (const d of DIVS) {
  art.logo[d] = logo(`public/brand/logo-${d}.svg`);
  art.black[d] = logo(`public/brand/logo-${d}-stacked.svg`, true);
}
fs.writeFileSync(
  "lib/papers/assets/art.js",
  `// Made by scripts/papers/art.mjs from public/brand and scripts/papers. Do not edit.\nexport const ART = ${JSON.stringify(art)};\n`
);
console.log("art.js", fs.statSync("lib/papers/assets/art.js").size, "bytes");
