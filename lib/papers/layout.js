// How our papers look (approved by the founders, 28 December 2026; pictures in the project files, documents-2026-12/
// approved). A paper is plain data: lib/papers/make.js turns records into it, renderPaper() turns it into a PDF.
import { Pdf, mix, textWidth, wrap } from "./pdf.js";

const DEEP = "#1C1C1C";
/** The colours of a division's papers. `link` is the web address; light accents are too faint for words. */
export const WORLDS = {
  company: { deep: DEEP, acc: "#3A6C8E", soft: "#D9D9D9", tint: "#F5F5F5", mut: "#4F4F4F", link: "#3A6C8E" },
  prints: { deep: "#003A4F", acc: "#007C92", soft: "#D7FCFF", tint: "#F2FEFF", mut: "#33616F", link: "#007C92" },
  multimedia: { deep: "#183630", acc: "#DDB06A", soft: "#C3CFBC", tint: "#F8F4EC", mut: "#3D544C", link: "#3D544C" },
  apparel: { deep: "#2F455C", acc: "#B89A7D", soft: "#DDD5CB", tint: "#F0EEEB", mut: "#536578", link: "#536578" },
  aid: { deep: "#00412E", acc: "#96BF8A", soft: "#E8EAE5", tint: "#F8F9F7", mut: "#2E6354", link: "#2E6354" },
};
export const GREEN = "#1A7F4F";
export const RED = "#C62F3E";
const WHITE = "#FFFFFF";
const ICON = {
  mail: "M3 5L21 5L21 19L3 19ZM3 7L12 13L21 7",
  phone:
    "M5 4L9 4L11 9L8 11C9.07 13.17 10.83 14.93 13 16L15 13L20 15L20 19C20 20.1 19.1 21 18 21C10.11 20.12 3.88 13.89 3 6C3 4.9 3.9 4 5 4",
  pin: "M12 21C12 21 19 15 19 9C19 5.13 15.87 2 12 2C8.13 2 5 5.13 5 9C5 15 12 21 12 21ZM12 6.5C10.62 6.5 9.5 7.62 9.5 9C9.5 10.38 10.62 11.5 12 11.5C13.38 11.5 14.5 10.38 14.5 9C14.5 7.62 13.38 6.5 12 6.5",
};
const WEDGE = "M318.8 0C340 16.7 362 32.1 384.9 46.6C387.2 48 389.1 47.6 390.5 45.3C401.6 28.1 415.4 13.1 431.9 0Z";

/** The papers' sizes in millimetres: margins, the first line, the header, the letterhead corner and the letters. */
const SIZES = {
  a4: {
    w: 210,
    h: 297,
    mx: 14,
    mt: 10,
    mb: 8,
    head: 16,
    logo: 15,
    wedge: [104, 37],
    rule: [4, 8],
    fs: 9.6,
    th: [2.5, 3.4],
    td: 2.6,
  },
  a4l: {
    w: 297,
    h: 210,
    mx: 14,
    mt: 9,
    mb: 8,
    head: 16,
    logo: 15,
    wedge: [165, 36],
    rule: [3, 6],
    fs: 9.6,
    th: [2.1, 3.4],
    td: 1.6,
  },
  a5: {
    w: 148,
    h: 210,
    mx: 10,
    mt: 7.5,
    mb: 6,
    head: 12.5,
    logo: 11.5,
    wedge: [70, 27],
    rule: [3, 5.5],
    fs: 8.2,
    th: [1.8, 2.6],
    td: 2,
  },
  a5l: {
    w: 210,
    h: 148,
    mx: 12,
    mt: 7.5,
    mb: 6,
    head: 12.5,
    logo: 11.5,
    wedge: [108, 28],
    rule: [3, 5.5],
    fs: 8.4,
    th: [1.8, 2.6],
    td: 2,
  },
};
const MM = 25.4 / 72;
const LH = 1.45;
const up = 0.363; // from the middle of a line down to its baseline, in ems (Inter)

/** Draws one paper: where it is on the page, and the pieces every paper is made of. */
class Sheet {
  constructor(pdf, p) {
    this.pdf = pdf;
    this.p = p;
    this.c = { ...WORLDS[p.world] };
    this.c.mark = p.mark === "green" ? GREEN : p.mark === "red" ? RED : p.mark === "accent" ? this.c.acc : this.c.deep;
    this.first = pdf.pages.length;
    this.turn(p.size);
  }
  /** Start pages of this size: A4 upright, then a sideways book, then upright again. */
  turn(size) {
    this.size = size;
    this.s = SIZES[size];
    this.small = size.startsWith("a5");
    this.right = this.s.w - this.s.mx;
    this.width = this.s.w - 2 * this.s.mx;
    this.run = "";
    this.newPage();
  }
  newPage() {
    const { pdf, s, c, p } = this;
    pdf.page(s.w, s.h);
    pdf.pages.at(-1).size = this.size;
    pdf.pattern(c.deep);
    const wedge = (x, y, color) => {
      const k = s.wedge[1] / 140;
      pdf.path(WEDGE, s.wedge[0] - 296 * k + x * k, y * k, k, { fill: color });
    };
    wedge(-20, -3, c.deep);
    wedge(0, 0, c.acc);
    pdf.logo(`logo.${p.world}`, s.mx, s.mt + (s.head - s.logo) / 2, s.logo);
    const fs = s.fs * 0.92,
      lh = fs * LH * MM,
      y = s.mt + s.head / 2 - lh;
    this.line(this.right, y, p.contact.rc, { size: fs, align: "right" });
    this.line(this.right, y + lh, p.contact.web, { size: fs, align: "right", font: "s", color: c.link });
    const ry = s.mt + s.head + s.rule[0];
    pdf.line(s.mx, ry, this.right, ry, { color: c.deep });
    pdf.box(s.mx, ry - 0.45, this.width * 0.62, 0.95, { fill: c.acc });
    this.y = ry + s.rule[1];
    this.bottom = s.h - s.mb - this.footHeight() - (this.small ? 3 : 4);
    // A page that carries on from the one before says what it belongs to.
    if (this.run) this.y += this.line(s.mx, this.y - 1, `${this.run}, continued`, { font: "s", color: c.mut }) + 1.5;
    this.top0 = this.y;
  }
  /** A line of text whose top is at y. */
  line(x, y, text, { size = this.s.fs, lh = LH, color = this.c.deep, ...o } = {}) {
    this.pdf.text(x, y + ((size * lh) / 2 + size * up) * MM, text, { size, color, ...o });
    return size * lh * MM;
  }
  /** A paragraph; returns its height. */
  para(x, y, w, text, { font = "r", size = this.s.fs, lh = LH, ...o } = {}) {
    const lines = wrap(text, font, size, w);
    lines.forEach((l, i) => this.line(x, y + i * size * lh * MM, l, { font, size, lh, ...o }));
    return lines.length * size * lh * MM;
  }
  paraHeight(w, text, { font = "r", size = this.s.fs, lh = LH } = {}) {
    return wrap(text, font, size, w).length * size * lh * MM;
  }
  /** Go to a new page when `h` more millimetres do not fit on this one. */
  need(h) {
    if (this.y + h <= this.bottom) return false;
    this.newPage();
    return true;
  }

  /* ---- The bottom of the page ---- */
  footParts() {
    const { s, p } = this,
      side = this.s.w > this.s.h,
      fs = s.fs * (this.size === "a5" ? 0.88 : 0.92),
      row = Math.max(fs * LH * MM, 3.4) + 0.7,
      contacts = [
        ["mail", p.contact.email],
        ["phone", p.contact.phones.join(", ")],
        ["pin", p.contact.address],
      ];
    const wide = contacts.map(([, t]) => 5.4 + textWidth(t, "r", fs)),
      cw = side ? wide.reduce((a, b) => a + b, 0) + 12 : Math.max(...wide),
      gap = this.size === "a5" ? 5 : 10,
      tw = this.width - cw - gap,
      f = p.foot || {};
    return {
      fs,
      row,
      contacts,
      wide,
      cw,
      side,
      tw,
      thanks: f.thanks,
      terms: f.terms,
      pad: side || this.small ? 2.6 : 3.6,
    };
  }
  footHeight() {
    const f = this.footParts(),
      left =
        (f.thanks ? this.paraHeight(f.tw, f.thanks, { font: "b", size: f.fs * 1.06 }) : 0) +
        (f.terms ? this.paraHeight(f.tw, f.terms, { size: f.fs }) : 0);
    return Math.max(left, f.side ? f.row : f.row * 3) + 2 * f.pad + this.s.fs * 0.82 * LH * MM;
  }
  /** The footers, once the number of pages is known. */
  finish() {
    const total = this.pdf.pages.length - this.first;
    for (let i = 0; i < total; i++) {
      this.pdf.turnTo(this.first + i);
      this.size = this.pdf.p.size;
      this.s = SIZES[this.size];
      this.small = this.size.startsWith("a5");
      this.right = this.s.w - this.s.mx;
      this.width = this.s.w - 2 * this.s.mx;
      const { s, c, p, pdf } = this,
        f = this.footParts(),
        top = s.h - s.mb - this.footHeight();
      pdf.line(s.mx, top, this.right, top, { color: c.deep });
      let y = top + f.pad;
      if (f.thanks) y += this.para(s.mx, y, f.tw, f.thanks, { font: "b", size: f.fs * 1.06 });
      if (f.terms) this.para(s.mx, y, f.tw, f.terms, { size: f.fs, color: c.mut });
      let x = f.side && !f.thanks && !f.terms ? s.mx : this.right - f.cw;
      y = top + f.pad;
      f.contacts.forEach(([icon, t], n) => {
        pdf.path(ICON[icon], x, y + (f.row - 3.4) / 2, 3.4 / 24, { stroke: c.acc, line: 0.28 });
        this.line(x + 5.4, y + (f.row - f.fs * LH * MM) / 2, t, { size: f.fs });
        if (f.side) x += f.wide[n] + 6;
        else y += f.row;
      });
      const size = s.fs * 0.82,
        fy = s.h - s.mb - size * LH * MM;
      this.line(s.mx, fy, p.contact.company, { size, color: c.mut });
      this.line(this.right, fy, [p.foot?.ref, `Page ${i + 1} of ${total}`].filter(Boolean).join("  ·  "), {
        size,
        color: c.mut,
        align: "right",
      });
    }
  }

  /* ---- Pieces ---- */
  title(x, y, w, text, size) {
    while (size > 12 && textWidth(text.toUpperCase(), "d", size, -0.025) > w) size -= 0.5;
    return this.line(x, y, text.toUpperCase(), { font: "d", size, lh: 1, track: -0.025 });
  }
  /** Small label over a value. */
  fact(x, y, w, [k, v], { font = "s", size = this.s.fs, color = this.c.deep, soft = this.c.mut } = {}) {
    const small = size * 0.84;
    const a = this.para(x, y, w, k, { size: small, lh: 1.3, color: soft });
    return a + this.para(x, y + a, w, v || "–", { font, size, color });
  }
  /** The coloured panel on the left with the QR code on its top edge. Returns its height; `h` draws it that tall. */
  panel(x, y, w, h) {
    const { p, s, c, small, pdf } = this,
      { qr, kv = [], to } = p.panel,
      pad = small ? 4.5 : 6,
      iw = w - 2 * pad,
      soft = mix(WHITE, 0.8, c.mark),
      top = qr ? (small ? 13 : 18) : 0,
      qs = small ? 26 : 34;
    const draw = (on) => {
      const put = (fn, height) => (on ? fn() : height());
      let cy = y + top + (qr ? (small ? 15.5 : 19) : pad);
      if (qr) {
        const o = { size: s.fs * 0.86, lh: 1.35, color: mix(WHITE, 0.95, c.mark) },
          cw = Math.min(iw, 42);
        cy += put(
          () => this.para(x + pad, cy, cw, qr.caption, o),
          () => this.paraHeight(cw, qr.caption, o)
        );
        if (qr.code)
          cy += put(
            () => this.para(x + pad, cy, cw, qr.code, { ...o, font: "s", color: WHITE }),
            () => this.paraHeight(cw, qr.code, { ...o, font: "s" })
          );
        cy += small ? 3.2 : 5;
      }
      const cols = small ? 1 : 2,
        kw = (iw - (cols - 1) * 3) / cols;
      for (let i = 0; i < kv.length; i += cols) {
        const hs = kv.slice(i, i + cols).map((f, n) => {
          const fx = x + pad + n * (kw + 3);
          if (on) return this.fact(fx, cy, kw, f, { color: WHITE, soft });
          return (
            this.paraHeight(kw, f[0], { size: s.fs * 0.84, lh: 1.3 }) + this.paraHeight(kw, f[1] || "–", { font: "s" })
          );
        });
        cy += Math.max(...hs) + (i + cols < kv.length ? (small ? 2 : 3) : 0);
      }
      if (to?.lines?.length) {
        cy += small ? 3 : 4.5;
        if (on) pdf.box(x + pad, cy, 8, 0.5, { fill: mix(WHITE, 0.7, c.mark) });
        cy += small ? 3.1 : 4.5;
        const lab = { size: s.fs * 0.84, lh: 1.3, color: soft };
        cy += put(
          () => this.para(x + pad, cy, iw, to.label, lab),
          () => this.paraHeight(iw, to.label, lab)
        );
        to.lines.forEach((l, i) => {
          const o = { font: i ? "r" : "s", color: WHITE };
          cy += put(
            () => this.para(x + pad, cy, iw, l, o),
            () => this.paraHeight(iw, l, o)
          );
        });
      }
      return cy + pad - y;
    };
    const mine = draw(false);
    if (h === undefined) return mine;
    pdf.box(x, y + top, w, h - top, { fill: c.mark, radius: 1.8 });
    if (qr) {
      const q = small ? 2 : 2.6;
      pdf.box(x + pad, y, qs, qs, { fill: WHITE, stroke: c.soft, radius: 1.6 });
      pdf.qr(qr.url, x + pad + q, y + q, qs - 2 * q);
    }
    draw(true);
    return h;
  }
  /** Title, lead line, key numbers, collection code and side block, beside the panel. Returns the height. */
  headline(x, y, w) {
    const { p, s, c, small, pdf } = this;
    let cy = y;
    cy += this.title(x, cy, w, p.title, small ? 21 : 34);
    if (p.lead) {
      const [k, v] = p.lead;
      if (small) {
        cy += 2;
        if (k) cy += this.line(x, cy, k, { size: 9.4, lh: 1.3, color: c.mut });
        if (v) {
          let size = 19;
          while (size > 10 && textWidth(v, "b", size, -0.02) > w) size -= 0.5;
          cy += this.line(x, cy, v, { size, lh: 1.2, font: "b", track: -0.02 });
        }
      } else {
        cy += 2.6;
        const kw = k ? textWidth(`${k} `, "r", 12.5) : 0;
        if (k) this.line(x, cy, k, { size: 12.5, lh: 1.3, color: c.mut });
        if (v) this.line(x + kw, cy, v, { size: 12.5, lh: 1.3, font: "b" });
        cy += 12.5 * 1.3 * MM;
      }
    }
    if (p.boxes?.length) {
      const edge = mix(c.deep, 0.2),
        n = p.boxes.length,
        gap = small ? 2 : 4,
        bw = (w - gap * (n - 1)) / n,
        o = { font: "b", size: small ? s.fs : s.fs * 1.08 };
      cy += small ? 4 : 6;
      pdf.line(x, cy, x + w, cy, { color: edge });
      const start = cy + (small ? 2.4 : 3.4);
      cy = start + Math.max(...p.boxes.map((b, i) => this.fact(x + i * (bw + gap), start, bw, b, o)));
      cy += small ? 2.4 : 3.4;
      pdf.line(x, cy, x + w, cy, { color: edge });
    }
    if (p.card) {
      cy += 4;
      const h = 6 + (s.fs * 0.84 * 1.3 + 15 * 1.3) * MM + this.paraHeight(w - 7.2, p.card.note, { size: s.fs * 0.88 });
      pdf.box(x, cy, w, h, { fill: WHITE, stroke: c.soft, radius: 1.8 });
      let q = cy + 3;
      q += this.line(x + 3.6, q, p.card.label, { size: s.fs * 0.84, lh: 1.3, color: c.mut });
      q += this.line(x + 3.6, q, p.card.code, { size: 15, lh: 1.3, font: "b", track: 0.06 });
      this.para(x + 3.6, q, w - 7.2, p.card.note, { size: s.fs * 0.88, color: c.mut });
      cy += h;
    }
    if (p.side?.rows?.length) {
      cy += 5;
      cy += this.line(x, cy, p.side.label, { font: "b" }) + 1.4;
      const steps = p.side.steps,
        kw = steps ? 7 : Math.max(29, ...p.side.rows.map(([k]) => textWidth(k, "r", s.fs))) + 4;
      for (const [k, v, big] of p.side.rows) {
        const o = big ? { font: "b", size: s.fs * 1.18, track: 0.02 } : { font: "s" };
        this.line(x, cy + 0.35, k, { color: c.mut });
        cy += 0.7 + this.para(x + kw, cy + 0.35, w - kw, v, o);
      }
    }
    return cy - y;
  }
  /** The top of a customer paper: the panel and the headline side by side. */
  top() {
    const pw = this.small ? 46 : 62,
      gap = this.small ? 6 : 9,
      x = this.s.mx,
      hx = x + pw + gap,
      hh = this.headline(hx, this.y, this.right - hx),
      h = Math.max(hh, this.panel(x, this.y, pw));
    this.panel(x, this.y, pw, h);
    this.y += h + (this.small ? 5.5 : 8);
  }
  /** Title on the left, a few facts on the right: statements, books and lists. */
  banner(title, lead, facts = []) {
    const y = this.y,
      w = facts.map(([k, v]) => Math.max(textWidth(k, "r", this.s.fs * 0.84), textWidth(v, "s", this.s.fs))),
      fw = w.reduce((a, b) => a + b, 0) + 8 * Math.max(0, w.length - 1),
      size = 22;
    const h = this.title(this.s.mx, y, this.width - fw - 8, title, size);
    const l = lead
      ? 2.6 + this.para(this.s.mx, y + h + 2.6, this.width - fw - 8, lead, { size: 12.5, lh: 1.3, color: this.c.mut })
      : 0;
    let x = this.right - fw;
    const fy = y + h + l - (this.s.fs * 0.84 * 1.3 + this.s.fs * LH) * MM;
    facts.forEach((f, i) => {
      this.fact(x, fy, w[i] + 1, f);
      x += w[i] + 8;
    });
    this.y = y + h + l + 6;
  }
  cards(items) {
    const { c, s, pdf } = this,
      h = 7.2 + (s.fs * 0.84 * 1.3 + 15 * 1.3 + s.fs * 0.86 * LH) * MM,
      w = this.width / items.length;
    this.need(h + 6);
    pdf.box(s.mx, this.y, this.width, h, { fill: WHITE, stroke: c.soft, radius: 1.8 });
    items.forEach(([k, v, sub], i) => {
      const x = s.mx + i * w;
      if (i) pdf.line(x, this.y + 3.6, x, this.y + h - 3.6, { color: c.soft });
      let y = this.y + 3.6;
      y += this.line(x + 4.5, y, k, { size: s.fs * 0.84, lh: 1.3, color: c.mut });
      let size = 15;
      while (size > 9 && textWidth(v, "b", size, -0.02) > w - 9) size -= 0.5;
      this.line(x + 4.5, y, v, { size, lh: (15 * 1.3) / size, font: "b", track: -0.02, color: neg(v) ? RED : c.deep });
      y += 15 * 1.3 * MM;
      if (sub) this.line(x + 4.5, y, sub, { size: s.fs * 0.86, color: c.mut });
    });
    this.y += h + 6;
  }
  /**
   * A table; its head is repeated on every page it runs over. columns: names. rows: arrays of text, or
   * { cells, total: "line" | "block" | "head" }. left: the columns read from the left, the rest are figures.
   * tail: the height of what follows (totals, lines to sign on) and must share a page with the last rows.
   * measure: only returns the height.
   */
  table(
    { columns, rows, left = [0], empty = "None" },
    { x = this.s.mx, width = this.width, dense = false, tail = 0, measure = false, heading = "" } = {}
  ) {
    const { c, s, pdf } = this,
      fs = s.fs,
      hs = fs * 0.9,
      px = s.th[1],
      py = dense ? Math.min(s.td, 1.6) : s.td,
      list = (rows.length ? rows : [[empty, ...columns.slice(1).map(() => "")]]).map((q) =>
        Array.isArray(q) ? { cells: q.map(txt) } : { ...q, cells: q.cells.map(txt) }
      ),
      edge = mix(c.deep, 0.14);
    // Figures take the room they need, words share what is left.
    const natural = columns.map((h, i) =>
      Math.max(
        textWidth(h, "s", hs),
        ...list.map((q) =>
          q.total === "head"
            ? 0
            : textWidth(
                q.cells[i] || "",
                q.total || i === columns.length - 1 ? "b" : "r",
                q.total === "block" ? fs * 1.06 : fs
              )
        )
      )
    );
    const free = width - columns.length * 2 * px,
      sum = (a) => a.reduce((t, v) => t + v, 0);
    let w = natural.slice();
    if (sum(natural) > free) {
      // The widest word columns give way first.
      let over = sum(natural) - free;
      const min = columns.map((h, i) => Math.max(textWidth(h, "s", hs), 14));
      while (over > 0.05) {
        const can = w.map((v, i) => (left.includes(i) && v > min[i] + 0.05 ? v : 0)),
          top = Math.max(...can);
        if (!top) break;
        const cut = Math.min(over, 1, top - min[can.indexOf(top)]);
        w[can.indexOf(top)] -= cut;
        over -= cut;
      }
      if (over > 0.05) w = w.map((v) => (v * free) / sum(w));
    } else {
      const share = left.length ? left : [0],
        extra = free - sum(natural),
        many = columns.length - share.length;
      if (columns.length <= 4) w[share[0]] += extra;
      else w = w.map((v, i) => v + (extra * (share.includes(i) ? 1 : 0.5)) / (share.length + many * 0.5));
    }
    const xs = w.map((_, i) => x + sum(w.slice(0, i)) + i * 2 * px),
      hh = hs * LH * MM + 2 * s.th[0];
    const head = () => {
      pdf.box(x, this.y, width, hh, { fill: c.deep, radius: [1.6, 1.6, 0, 0] });
      columns.forEach((h, i) =>
        this.line(left.includes(i) ? xs[i] + px : xs[i] + px + w[i], this.y + s.th[0], h, {
          size: hs,
          font: "s",
          color: WHITE,
          align: left.includes(i) ? "left" : "right",
        })
      );
      this.y += hh;
    };
    let stripe = 0;
    const height = (q) => {
      const size = q.total === "block" ? fs * 1.06 : fs,
        span = q.total === "head" ? width - 2 * px : 0;
      const cells = q.cells.map((t, i) => {
        const font = q.total || (i === columns.length - 1 && !left.includes(i)) ? (q.total ? "b" : "s") : "r";
        return { font, lines: wrap(t, font, size, (span && !i ? span : w[i]) + 0.05) };
      });
      return { cells, size, h: Math.max(...cells.map((l) => l.lines.length)) * size * LH * MM + 2 * py };
    };
    const room = this.bottom - this.top0 - hh;
    const sized = list.map((q) => ({ ...height(q), q }));
    const tall = (from, to = sized.length) => sum(sized.slice(from, to).map((z) => z.h));
    if (measure) return hh + tall(0);
    // The last two rows go with what follows, so totals and signatures never stand alone on a page.
    let last2 = sized.length,
      plain = 0;
    while (last2 > 0 && plain < 2) if (!sized[--last2].q.total) plain++;
    const above = heading ? 9 : 0,
      all = above + hh + tall(0) + tail;
    // The head is never left without rows under it, and a short table is moved whole instead of being cut.
    if (
      this.y > this.top0 &&
      (this.y + above + hh + tall(0, Math.min(2, sized.length)) > this.bottom ||
        (this.y + all > this.bottom && dense && all < (this.bottom - this.top0) * 0.4))
    )
      this.newPage();
    if (heading) this.y += this.para(this.s.mx, this.y, this.width, heading, { font: "b", size: 12.5, lh: 1.3 }) + 2.5;
    head();
    let here = 0;
    for (let n = 0; n < sized.length; n++) {
      // A total never stands alone at the top of a page.
      let next = n + 1;
      if (!sized[n].q.total) while (sized[next]?.q.total) next++;
      const over = this.y + tall(n, next) > this.bottom,
        with2 = n === last2 && this.y + tall(n) + tail > this.bottom && tall(n) + tail < room;
      // A row is not cut, except a very tall one (a long description): its lines run on to the next page.
      const z = sized[n],
        step = z.size * LH * MM,
        lines = Math.max(...z.cells.map((l) => l.lines.length)),
        fit = Math.floor((this.bottom - this.y - 2 * py) / step);
      if (this.y + z.h > this.bottom && z.h > room * 0.3 && lines > 6 && fit > 2) {
        const at = Math.min(fit, lines - 3),
          part = (from, to) => ({
            ...z,
            cells: z.cells.map((l) => ({ ...l, lines: l.lines.slice(from, to) })),
            h: ((to ?? lines) - from) * step + 2 * py,
          });
        sized.splice(n, 1, part(0, at), { ...part(at), rest: true });
        if (last2 > n) last2++;
      } else if (here && (over || with2)) {
        this.newPage();
        head();
        here = 0;
        n--; // the same row again, now on its new page
        continue;
      }
      here++;
      const { q, cells, size, h, rest } = sized[n],
        last = n === sized.length - 1;
      if (rest) stripe--;
      const block = q.total === "block",
        fill = block ? c.deep : q.total ? WHITE : stripe % 2 ? c.tint : WHITE;
      stripe = q.total ? 0 : stripe + 1;
      pdf.box(x, this.y, width, h, { fill, radius: block && last ? [0, 0, 1.6, 1.6] : 0 });
      if (q.total === "line") pdf.line(x, this.y, x + width, this.y, { color: c.deep, line: 0.35 });
      else if (!block) pdf.line(x, this.y + h, x + width, this.y + h, { color: edge, line: 0.2 });
      cells.forEach(({ font, lines }, i) => {
        const l = left.includes(i);
        lines.forEach((t, k) =>
          this.line(
            l ? xs[i] + px + (q.indent && !i ? 4 : 0) : xs[i] + px + w[i],
            this.y + py + k * size * LH * MM,
            t,
            {
              size,
              font,
              color: block ? WHITE : neg(t) ? RED : c.deep,
              align: l ? "left" : "right",
            }
          )
        );
      });
      this.y += h;
    }
  }
  /** A note on the left and the totals on the right; the last total is a solid block. */
  after(note, totals = [], { measure = false, tail = 0 } = {}) {
    if (!measure) this.left = this.y;
    if (!note && !totals.length) return 0;
    const { s, c, pdf, small } = this,
      gap = small ? 4 : 6,
      tw = this.size === "a5" ? 68 : 84,
      size = s.fs,
      nw = this.width - (totals.length ? tw + 8 : 0),
      big = size * 1.22,
      bp = small ? 2.3 : 3.1;
    const line = size * LH * MM + 2.2,
      th = totals.reduce((h, t) => h + (t[2] ? big * LH * MM + 2 * bp + 1.8 : line), 0),
      ns = size * 0.95;
    const words = note ? wrap(note.text, "r", ns, nw) : [],
      nl = ns * LH * MM,
      nh = note ? nl * (1 + words.length) : 0;
    // A long note goes under the totals, across the whole page, and may run on to the next one.
    if (nh > 45 && totals.length) {
      const h = this.after(null, totals, { measure, tail: 14 });
      if (measure) return h;
      this.y += 2;
      return this.after(note);
    }
    const together = Math.max(th, Math.min(nh, 45));
    if (measure) return gap + together;
    this.y += gap;
    if (nh <= 45 && this.y + together + tail > this.bottom) this.newPage();
    else this.need(Math.min(together, 14));
    const y = this.y,
      page = pdf.p;
    let ty = y;
    for (const [k, v, strong] of totals) {
      const x = this.right - tw,
        o = strong ? { size: big, font: "b", color: WHITE } : { size };
      if (strong) {
        ty += 1.8;
        const h = big * LH * MM + 2 * bp;
        pdf.box(x, ty, tw, h, { fill: c.mark, radius: 1.6 });
        this.line(x + 3.4, ty + bp, k, o);
        this.line(this.right - 3.4, ty + bp, v, { ...o, align: "right" });
        ty += h;
      } else {
        this.line(x + 3.4, ty + 1.1, k, { ...o, color: c.mut });
        this.line(this.right - 3.4, ty + 1.1, v, { ...o, align: "right" });
        ty += line;
      }
    }
    let ny = y;
    if (note) {
      ny += this.line(s.mx, ny, note.title, { size: ns, font: "b" });
      for (const l of words) {
        if (ny + nl > this.bottom) {
          this.newPage();
          ny = this.y;
        }
        ny += this.line(s.mx, ny, l, { size: ns, color: c.mut });
      }
    }
    this.left = ny;
    this.y = pdf.p === page ? Math.max(ty, ny) : ny;
  }
  /** Lines for people to sign on. No names are printed. */
  sign(people, { measure = false } = {}) {
    const { s, c, pdf, small } = this,
      gap = small ? 7 : 9,
      space = small ? 17 : 13,
      w = (this.width - gap * (people.length - 1)) / people.length,
      h = space + 1.4 + s.fs * LH * 1.9 * MM;
    if (measure) return h;
    this.need(h);
    this.y += space;
    people.forEach((t, i) => {
      const x = s.mx + i * (w + gap);
      pdf.line(x, this.y, x + w, this.y, { color: c.deep });
      const a = this.line(x, this.y + 1.4, t, { font: "b" });
      this.line(x, this.y + 1.4 + a, "Name, signature and date", { size: s.fs * 0.84, color: c.mut });
    });
    this.y += h - space;
  }
  /** A rubber stamp in the free space at the bottom left of the last page, when there is room for it. */
  stamp(text, color = this.c.mark) {
    const { s, pdf } = this,
      y = s.h - (this.small ? 45 : 60),
      size = 15,
      w = textWidth(text, "b", size, 0.1) + 7,
      x = s.mx + 3,
      h = 8.6;
    // The totals stand on the right, so only what is on the left counts.
    if ((this.left ?? this.y) > y - h - 8) return;
    const a = (8 * Math.PI) / 180,
      pt = 72 / 25.4;
    pdf.put(
      `q ${Math.cos(a).toFixed(4)} ${Math.sin(a).toFixed(4)} ${(-Math.sin(a)).toFixed(4)} ${Math.cos(a).toFixed(4)} ${(x * pt).toFixed(2)} ${((s.h - y) * pt).toFixed(2)} cm 1 0 0 1 ${(-x * pt).toFixed(2)} ${(-(s.h - y) * pt).toFixed(2)} cm`
    );
    const ink = mix(color, 0.85);
    pdf.box(x, y - h, w, h, { stroke: ink, line: 0.8, radius: 2 });
    pdf.text(x + 3.5, y - h / 2 + size * up * MM, text, { font: "b", size, color: ink, track: 0.1 });
    pdf.put("Q");
  }
}
const txt = (v) => (v === null || v === undefined ? "" : String(v));
const neg = (v) => /^\(₦|^−₦/.test(v);

/* ---- One function for each shape of paper ---- */

/** Quotations, invoices, receipts, credit and delivery notes, payment slips, customer statements. */
function letter(pdf, p) {
  const d = new Sheet(pdf, p);
  const ref = p.foot?.ref || "";
  d.run = ref.startsWith(p.title) ? ref : `${p.title} ${ref}`.trim();
  d.top();
  const sign = p.sign ? d.sign(p.sign, { measure: true }) : 0;
  if (p.table) d.table(p.table, { tail: d.after(p.note, p.totals, { measure: true }) + sign });
  d.after(p.note, p.totals, { tail: sign });
  if (p.sign) d.sign(p.sign);
  if (p.stamp) d.stamp(p.stamp, p.stamp === "VOID" ? RED : undefined);
  d.finish();
}
/** Statements, books and lists: parts one after the other. A part with a `size` starts a new page. */
function report(pdf, p) {
  const d = new Sheet(pdf, { ...p, size: p.parts[0].size || p.size });
  p.parts.forEach((part, i) => {
    if (part.size && i) d.turn(part.size);
    if (part.title) {
      d.run = [part.title, part.lead].filter(Boolean).join(", ");
      d.banner(part.title, part.lead, part.facts);
    }
    if (part.cards) d.cards(part.cards);
    const tables = part.tables || [],
      ending =
        (part.note ? 8 + d.paraHeight(d.width, part.note) : 0) + (part.sign ? d.sign(part.sign, { measure: true }) : 0);
    for (const t of tables) {
      d.table(t, { dense: true, heading: t.heading, tail: t === tables.at(-1) && ending ? 5 + ending : 0 });
      d.y += 5;
    }
    if (part.note) {
      d.need(ending);
      d.y += d.para(d.s.mx, d.y, d.width, part.note, { color: d.c.mut }) + 2;
    }
    if (part.sign) d.sign(part.sign);
  });
  d.finish();
}
/** A payslip: half a page sideways, earnings and deductions side by side. */
function payslip(pdf, p, size = p.size) {
  const d = new Sheet(pdf, { ...p, size }),
    { s, c } = d,
    qs = 21,
    y = d.y,
    tw = Math.max(textWidth("PAYSLIP", "d", 22, -0.025), 44) + 8;
  const h = d.title(s.mx, y, tw, p.title, 22);
  d.line(s.mx, y + h + 2.6, p.period, { size: 12.5, lh: 1.3, color: c.mut });
  const fx = s.mx + tw,
    fw = (d.right - qs - 8 - fx - 6) / 2;
  let fy = y;
  for (let i = 0; i < p.facts.length; i += 2)
    fy += Math.max(...p.facts.slice(i, i + 2).map((f, n) => d.fact(fx + n * (fw + 6), fy, fw, f))) + 2;
  pdf.qr(p.qr.url, d.right - qs, y, qs);
  d.y = Math.max(fy, y + qs) + 4;
  const top = d.y,
    w = (d.width - 6) / 2;
  let low = top;
  const dense = size === "a4";
  // A payslip with very many lines takes a whole page, so it is always one piece of paper.
  const need =
    Math.max(...p.tables.map((t) => d.table(t, { width: w, measure: true, dense }))) +
    d.after(p.note, p.totals, { measure: true });
  if (size !== "a4" && top + need > d.bottom) {
    pdf.pages.length = d.first;
    return payslip(pdf, p, "a4");
  }
  p.tables.forEach((t, i) => {
    d.y = top;
    d.table(t, { x: s.mx + i * (w + 6), width: w, dense });
    low = Math.max(low, d.y);
  });
  d.y = low;
  d.after(p.note, p.totals);
  d.finish();
}

/** The counter slip: black on an 80 mm roll, as long as it needs to be. */
function slip(pdf, p) {
  const W = 80,
    x = 4,
    R = W - x,
    fs = 8.6;
  // Drawn twice: first to find the length, then on a page of that length.
  const draw = (len) => {
    const pd = len ? pdf : new Pdf();
    pd.page(W, len || 1000);
    let y = 5;
    const line = (
      t,
      {
        size = fs,
        lh = LH,
        font = "r",
        align = "left",
        at = align === "right" ? R : align === "center" ? W / 2 : x,
        track = 0,
        keep = false,
      } = {}
    ) => {
      pd.text(at, y + ((size * lh) / 2 + size * up) * MM, t, { size, font, align, track });
      if (!keep) y += size * lh * MM;
    };
    const center = (t, o = {}) =>
      wrap(t, o.font || "r", o.size || fs, W - 2 * x).forEach((l) => line(l, { ...o, align: "center" }));
    const dash = () => {
      y += 2.6;
      pd.line(x, y, R, y, { line: 0.3, dash: [1, 0.8] });
      y += 2.6;
    };
    const row = (k, v, { bold = false, size = fs, strong = bold } = {}) => {
      y += size > fs ? 0.8 : 0.4;
      const vw = textWidth(v, strong ? "b" : "r", size);
      line(v, { size, font: strong ? "b" : "r", align: "right", keep: true });
      wrap(k, bold ? "b" : "r", size, R - x - vw - 3).forEach((l) => line(l, { size, font: bold ? "b" : "r" }));
      y += size > fs ? 0.8 : 0.4;
    };
    pd.logo(`black.${p.world}`, W / 2, y, 24, { center: true });
    y += 25.5;
    for (const l of p.head) center(l, { lh: 1.4 });
    dash();
    for (const [k, v, b] of p.facts) row(k, v, { strong: b });
    dash();
    for (const it of p.items) {
      row(it.name, it.amount);
      if (it.sub) {
        y -= 0.4;
        line(it.sub, { size: fs * 0.84 });
        y += 0.4;
      }
    }
    dash();
    for (const t of p.totals) row(t[0], t[1], { bold: t[2] === "big", strong: !!t[2], size: t[2] === "big" ? 11 : fs });
    dash();
    y += 1;
    pd.qr(p.qr.url, W / 2 - 16, y, 32, "#000000");
    y += 33.6;
    if (p.code) {
      center("Collection code", { size: fs * 0.84 });
      center(p.code, { size: 17, lh: 1.25, font: "b", track: 0.06 });
    }
    center(p.note, {});
    return y + 6;
  };
  draw(Math.ceil(draw(0)));
}

/** Job labels: 80 × 100 mm on the same roll, one page for each package. */
function label(pdf, p) {
  const W = 80,
    m = 5,
    count = p.packages || 1;
  for (let n = 1; n <= count; n++) {
    pdf.page(W, 100);
    const line = (x, y, t, { size = 9, lh = LH, ...o } = {}) => {
      pdf.text(x, y + ((size * lh) / 2 + size * up) * MM, t, { size, ...o });
      return size * lh * MM;
    };
    pdf.logo(`black.${p.world}`, m, m, 19);
    line(W - m, m + 3, "Package", { align: "right" });
    line(W - m, m + 7.6, `${n} of ${count}`, { align: "right", font: "b", size: 18, lh: 1.15 });
    let y = m + 22;
    pdf.line(m, y, W - m, y, { line: 0.5 });
    y += 3;
    let size = 20.5;
    while (size > 10 && textWidth(p.ref, "d", size, -0.035) > W - 2 * m) size -= 0.5;
    y += line(m, y, p.ref, { font: "d", size, lh: 1.1, track: -0.035 }) + 3;
    pdf.qr(p.url, m, y, 32, "#000000");
    const x = m + 36,
      w = W - m - x;
    let q = y;
    for (const [k, v] of p.lines) {
      q += line(x, q, k, { size: 7.9, lh: 1.3 });
      for (const l of cut(wrap(v, "s", 9.5, w), k === "Job" ? 2 : 1, 9.5, w))
        q += line(x, q, l, { size: 9.5, lh: 1.3, font: "s" });
      q += 1.1;
    }
    y = Math.max(q, y + 32) + 2;
    for (const l of wrap(p.note, "r", 8.1, W - 2 * m)) y += line(m, y, l, { size: 8.1 });
  }
}
/** The first `n` lines, the last one ending in "…" when something was left out. */
function cut(lines, n, size, w) {
  if (lines.length <= n) return lines;
  let last = lines[n - 1];
  while (last && textWidth(`${last}…`, "s", size) > w) last = last.slice(0, -1);
  return [...lines.slice(0, n - 1), `${last.trimEnd()}…`];
}

const SHAPES = { letter, report, payslip, slip, label };
/** A paper as a PDF file (a Buffer). spy(page, x, y, text): told of every line of text, for the tests. */
export function renderPaper(paper, spy) {
  const pdf = new Pdf({
    spy,
    title: paper.file.replace(/\.pdf$/, "").replace(/[_-]+/g, " "),
  });
  SHAPES[paper.shape](pdf, paper);
  return pdf.bytes();
}
