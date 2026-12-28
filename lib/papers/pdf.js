// A small PDF writer for our own papers: real text (it can be selected and searched), sharp shapes, small files.
// It is pure JavaScript with no outside library, so the same file is made for the website and the Android app, and a
// paper takes a few milliseconds of server time. Distances are in millimetres from the top left corner of the page,
// text sizes in points.
import zlib from "node:zlib";
import QRCode from "qrcode";
import { FONTS } from "./assets/fonts.js";
import { ART } from "./assets/art.js";

const PT = 72 / 25.4;
const r = (n) => String(Math.round(n * 1000) / 1000);
const rgb = (hex) => [1, 3, 5].map((i) => r(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");
/** A share `p` of colour `a` over colour `b`, as one plain colour (papers use no see-through ink). */
export const mix = (a, p, b = "#FFFFFF") =>
  "#" +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p))
        .toString(16)
        .padStart(2, "0")
    )
    .join("");

const fontOf = {};
function font(k) {
  if (fontOf[k]) return fontOf[k];
  const f = FONTS[k],
    map = new Map([...f.chars].map((c, i) => [c, { gid: f.gids[i], w: f.widths[i] }]));
  return (fontOf[k] = { ...f, map });
}
const SAME = { "‐": "-", "‑": "-", "‒": "–", "―": "—", "\u2007": " ", "\u2009": " ", "\u202f": " ", "\t": " ", ʼ: "’" };
const cleaned = new Map();
/** Text with only letters the paper's font has: accents it lacks are dropped, pictures too, the rest becomes "?". */
export function printable(text, k = "r") {
  const s = String(text ?? ""),
    key = k + s;
  if (cleaned.has(key)) return cleaned.get(key);
  const { map } = font(k);
  let out = "";
  for (const c of s.normalize("NFC")) {
    if (map.has(c)) out += c;
    else if (SAME[c]) out += SAME[c];
    else {
      const base = [...c.normalize("NFKD")].filter((x) => map.has(x)).join("");
      out += base || (/\p{Extended_Pictographic}|\p{M}|\p{C}/u.test(c) ? "" : "?");
    }
  }
  if (cleaned.size > 5000) cleaned.clear();
  cleaned.set(key, out);
  return out;
}
/** The width of a line of text in millimetres. `track` is extra space after each letter, in ems. */
export function textWidth(text, k = "r", size = 10, track = 0) {
  const f = font(k),
    s = [...printable(text, k)];
  let w = 0;
  s.forEach((c, i) => (w += f.map.get(c).w + (i ? f.kern[s[i - 1] + c] || 0 : 0) + track * 1000));
  return (w * size) / 1000 / PT;
}
/** Text cut into lines no wider than `w` millimetres; a word that is too long is cut. Line breaks are kept. */
export function wrap(text, k, size, w) {
  const out = [];
  for (const para of String(text ?? "").split(/\r?\n/)) {
    let line = "";
    for (let word of para.split(/ +/)) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, k, size) <= w) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      while (textWidth(word, k, size) > w && word.length > 1) {
        let n = word.length - 1;
        while (n > 1 && textWidth(word.slice(0, n), k, size) > w) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}

export class Pdf {
  constructor({ title = "", author = "Zulhaco Horizon Ltd", spy } = {}) {
    this.spy = spy;
    this.info = { title, author };
    this.pages = [];
    this.fonts = new Set();
    this.art = new Set();
  }
  /** A new page; everything drawn after this goes on it. */
  page(w, h) {
    this.p = { w, h, ops: [], links: [] };
    this.pages.push(this.p);
    return this;
  }
  /** Go back to an earlier page, for the page numbers. */
  turnTo(i) {
    this.p = this.pages[i];
  }
  put(s) {
    this.p.ops.push(s);
  }
  xy(x, y) {
    return `${r(x * PT)} ${r((this.p.h - y) * PT)}`;
  }
  /** One line of text with its baseline at y. align: "left" (x is the start), "right" (the end) or "center". */
  text(x, y, text, { font: k = "r", size = 10, color = "#000000", align = "left", track = 0, turn = 0 } = {}) {
    const f = font(k),
      s = [...printable(text, k)];
    if (!s.length) return;
    this.spy?.(this.pages.indexOf(this.p), x, y, text);
    this.fonts.add(k);
    const w = align === "left" ? 0 : textWidth(text, k, size, track);
    let run = "",
      tj = "";
    s.forEach((c, i) => {
      const gap = i ? f.kern[s[i - 1] + c] : 0;
      if (gap) {
        tj += `<${run}>${-gap}`;
        run = "";
      }
      run += f.map.get(c).gid.toString(16).padStart(4, "0");
    });
    const x0 = x - (align === "right" ? w : align === "center" ? w / 2 : 0),
      a = (turn * Math.PI) / 180,
      m = turn ? `${r(Math.cos(a))} ${r(Math.sin(a))} ${r(-Math.sin(a))} ${r(Math.cos(a))}` : "1 0 0 1";
    this.put(
      `BT /F${k} ${r(size)} Tf ${rgb(color)} rg ${r(track * size)} Tc ${m} ${this.xy(x0, y)} Tm [${tj}<${run}>] TJ ET`
    );
  }
  /** A box. `radius` rounds all corners, or the four given as [top left, top right, bottom right, bottom left]. */
  box(x, y, w, h, { fill, stroke, line = 0.25, radius = 0 } = {}) {
    const c = Array.isArray(radius) ? radius : [radius, radius, radius, radius],
      k = 0.5523,
      at = (a, b) => this.xy(a, b);
    let d;
    if (!c.some(Boolean)) d = `${at(x, y + h)} ${r(w * PT)} ${r(h * PT)} re`;
    else {
      const [a, b, e, g] = c;
      d = [
        `${at(x + a, y)} m ${at(x + w - b, y)} l`,
        b && `${at(x + w - b + b * k, y)} ${at(x + w, y + b - b * k)} ${at(x + w, y + b)} c`,
        `${at(x + w, y + h - e)} l`,
        e && `${at(x + w, y + h - e + e * k)} ${at(x + w - e + e * k, y + h)} ${at(x + w - e, y + h)} c`,
        `${at(x + g, y + h)} l`,
        g && `${at(x + g - g * k, y + h)} ${at(x, y + h - g + g * k)} ${at(x, y + h - g)} c`,
        `${at(x, y + a)} l`,
        a && `${at(x, y + a - a * k)} ${at(x + a - a * k, y)} ${at(x + a, y)} c`,
        "h",
      ]
        .filter(Boolean)
        .join(" ");
    }
    if (fill) this.put(`${rgb(fill)} rg ${d} f`);
    if (stroke) this.put(`${rgb(stroke)} RG ${r(line * PT)} w ${d} S`);
  }
  line(x1, y1, x2, y2, { color = "#000000", line = 0.25, dash } = {}) {
    this.put(
      `${rgb(color)} RG ${r(line * PT)} w ${dash ? `[${dash.map((n) => r(n * PT)).join(" ")}] 0 d ` : ""}${this.xy(x1, y1)} m ${this.xy(x2, y2)} l S${dash ? " [] 0 d" : ""}`
    );
  }
  /** A path written with absolute M, L, C and Z, placed at x, y with `k` millimetres for each of its units. */
  path(d, x, y, k, { fill, stroke, line = 0.25 } = {}) {
    const at = (a, b) => this.xy(x + a * k, y + b * k);
    let s = "";
    for (const [, c, rest] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
      const n = rest.trim()
        ? rest
            .trim()
            .split(/[\s,]+/)
            .map(Number)
        : [];
      if (c === "Z") s += "h ";
      else {
        for (let i = 0; i < n.length; i += 2) s += `${at(n[i], n[i + 1])} `;
        s += { M: "m ", L: "l ", C: "c " }[c];
      }
    }
    if (fill) this.put(`${rgb(fill)} rg ${s}f`);
    if (stroke) this.put(`${rgb(stroke)} RG ${r(line * PT)} w 1 J 1 j ${s}S 0 J 0 j`);
  }
  /** A logo from assets/art.js ("logo.prints", "black.aid") at a given height. Returns its width. */
  logo(name, x, y, h, { center = false } = {}) {
    const [a, b] = name.split("."),
      art = ART[a][b],
      k = h / art.h,
      w = art.w * k,
      x0 = center ? x - w / 2 : x;
    this.art.add(name);
    this.put(`q ${r(k * PT)} 0 0 ${r(k * PT)} ${this.xy(x0, y + h)} cm /${a}_${b} Do Q`);
    return w;
  }
  /** The letterhead pattern over the whole page, faint. */
  pattern(color) {
    const name = this.p.w > this.p.h ? "sideways" : "upright",
      a = ART.pattern[name],
      k = Math.max((this.p.w * PT) / a.w, (this.p.h * PT) / a.h);
    this.art.add(`pattern.${name}`);
    this.put(
      `q /Faint gs ${rgb(color)} rg ${r(k)} 0 0 ${r(k)} 0 ${r(this.p.h * PT - a.h * k)} cm /pattern_${name} Do Q`
    );
  }
  /** A QR code in a square of `size` millimetres. It can also be tapped on a screen. */
  qr(url, x, y, size, color = "#1C1C1C") {
    const { modules } = QRCode.create(String(url), { errorCorrectionLevel: "M" }),
      n = modules.size,
      k = size / n;
    let d = "";
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        if (!modules.get(j, i)) continue;
        let e = i;
        while (e < n && modules.get(j, e)) e++;
        d += `${this.xy(x + i * k, y + (j + 1) * k)} ${r((e - i) * k * PT)} ${r(k * PT)} re `;
        i = e;
      }
    this.put(`${rgb(color)} rg ${d}f`);
    if (/^https?:/.test(url)) this.link(url, x, y, size, size);
  }
  link(url, x, y, w, h) {
    this.p.links.push({ url, box: `${this.xy(x, y + h)} ${this.xy(x + w, y)}` });
  }

  /** The finished file. */
  bytes() {
    const objs = [],
      add = (s) => objs.push(s) && objs.length,
      later = () => objs.push(null) && objs.length,
      stream = (dict, data) =>
        Buffer.concat([Buffer.from(`<<${dict}/Length ${data.length}>>\nstream\n`), data, Buffer.from("\nendstream")]);
    const str = (s) =>
      `<FEFF${[...Buffer.from(String(s), "utf16le").swap16()].map((b) => b.toString(16).padStart(2, "0")).join("")}>`;
    const catalog = later(),
      tree = later();
    const fonts = [...this.fonts].map((k) => {
      const f = font(k),
        name = `ZULHCO+${f.name}`,
        file = add(stream(`/Filter/FlateDecode/Length1 ${f.length}`, Buffer.from(f.file, "base64"))),
        [x0, y0, x1, y1] = f.box;
      const desc = add(
        `<</Type/FontDescriptor/FontName/${name}/Flags 4/FontBBox[${x0} ${y0} ${x1} ${y1}]/ItalicAngle 0/Ascent ${f.ascent}/Descent ${f.descent}/CapHeight 727/StemV 90/FontFile2 ${file} 0 R>>`
      );
      const W = f.gids.map((g, i) => `${g}[${f.widths[i]}]`).join("");
      const cid = add(
        `<</Type/Font/Subtype/CIDFontType2/BaseFont/${name}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${desc} 0 R/CIDToGIDMap/Identity/DW 500/W[${W}]>>`
      );
      const hex = (n) => n.toString(16).padStart(4, "0"),
        chars = [...f.chars],
        seen = new Set(),
        rows = f.gids.flatMap((g, i) =>
          seen.has(g) ? [] : (seen.add(g), [`<${hex(g)}><${hex(chars[i].charCodeAt(0))}>`])
        );
      let map = "";
      for (let i = 0; i < rows.length; i += 100)
        map += `${Math.min(100, rows.length - i)} beginbfchar\n${rows.slice(i, i + 100).join("\n")}\nendbfchar\n`;
      const uni = add(
        stream(
          "/Filter/FlateDecode",
          zlib.deflateSync(
            Buffer.from(
              `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000><ffff> endcodespacerange\n${map}endcmap CMapName currentdict /CMap defineresource pop end end`
            )
          )
        )
      );
      return `/F${k} ${add(`<</Type/Font/Subtype/Type0/BaseFont/${name}/Encoding/Identity-H/DescendantFonts[${cid} 0 R]/ToUnicode ${uni} 0 R>>`)} 0 R`;
    });
    const arts = [...this.art].map((name) => {
      const [a, b] = name.split("."),
        x = ART[a][b];
      const id = add(
        stream(
          `/Type/XObject/Subtype/Form/BBox[0 0 ${x.w} ${x.h}]/Resources<<>>/Filter/FlateDecode`,
          Buffer.from(x.data, "base64")
        )
      );
      return `/${a}_${b} ${id} 0 R`;
    });
    const res = add(`<</Font<<${fonts.join("")}>>/XObject<<${arts.join("")}>>/ExtGState<</Faint<</ca 0.04>>>>>>`);
    const kids = this.pages.map((p) => {
      const c = add(stream("/Filter/FlateDecode", zlib.deflateSync(Buffer.from(p.ops.join("\n"), "latin1")))),
        links = p.links.map((l) =>
          add(
            `<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${l.box}]/A<</S/URI/URI(${encodeURI(decodeURI(l.url)).replace(/[()\\]/g, "\\$&")})>>>>`
          )
        );
      return add(
        `<</Type/Page/Parent ${tree} 0 R/MediaBox[0 0 ${r(p.w * PT)} ${r(p.h * PT)}]/Resources ${res} 0 R/Contents ${c} 0 R${links.length ? `/Annots[${links.map((i) => `${i} 0 R`).join(" ")}]` : ""}>>`
      );
    });
    objs[tree - 1] = `<</Type/Pages/Count ${kids.length}/Kids[${kids.map((i) => `${i} 0 R`).join(" ")}]>>`;
    // PrintScaling None: the printer screen starts at the real size, so slips and labels fit their roll.
    objs[catalog - 1] =
      `<</Type/Catalog/Pages ${tree} 0 R/Lang(en-NG)/ViewerPreferences<</PrintScaling/None/DisplayDocTitle true>>>>`;
    const info = add(`<</Title${str(this.info.title)}/Author${str(this.info.author)}/Producer(Zulhaco)>>`);
    const out = [Buffer.from("%PDF-1.7\n%\xE2\xE3\xCF\xD3\n", "latin1")],
      at = [];
    let n = out[0].length;
    const push = (b) => {
      out.push(b);
      n += b.length;
    };
    objs.forEach((o, i) => {
      at.push(n);
      push(Buffer.from(`${i + 1} 0 obj\n`));
      push(Buffer.isBuffer(o) ? o : Buffer.from(o, "latin1"));
      push(Buffer.from("\nendobj\n"));
    });
    const xref = n;
    push(
      Buffer.from(
        `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size ${objs.length + 1}/Root ${catalog} 0 R/Info ${info} 0 R>>\nstartxref\n${xref}\n%%EOF\n`
      )
    );
    return Buffer.concat(out);
  }
}
