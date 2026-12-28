import test from "node:test";
import assert from "node:assert/strict";
import { renderPaper } from "../lib/papers/layout.js";
import { labelPaper, letterPaper, listPaper, payslipPaper, slipPaper, totalRow } from "../lib/papers/make.js";
import { textWidth, wrap } from "../lib/papers/pdf.js";

const co = { legal: "Zulhaco Horizon Ltd", rc: "RC 1", domain: "zulhaco.test", phones: ["0800"], email: "a@b.c" };
const THANKS = "Thank you ever so much";
/** The text of every page, body and footer apart. */
function read(paper) {
  const pages = [];
  let foot = false;
  const pdf = renderPaper(paper, (i, x, y, text) => {
    const p = (pages[i] ||= { body: [], foot: [] });
    if ([paper.foot.thanks, paper.foot.terms, paper.contact.email].includes(text)) foot = true;
    p[foot ? "foot" : "body"].push({ x, y, text });
  });
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  for (const p of pages) {
    const end = Math.min(...p.foot.map((t) => t.y));
    for (const t of p.body) assert.ok(t.y < end - 2, `“${t.text}” runs into the bottom of the page`);
  }
  return pages;
}
const words = (p) => p.body.map((t) => t.text);
const invoice = (n, extra = {}) =>
  letterPaper(
    {
      division: "prints",
      title: "Invoice",
      lead: ["Amount due", "₦5,000"],
      panel: [["Date", "4 Jan 2027"]],
      to: { label: "Billed to", lines: ["Amina Bello"] },
      boxes: [["Invoice number", "INV-2027-0014"]],
      qr: { url: "https://zulhaco.test/x", caption: "Scan to pay" },
      rows: Array.from({ length: n }, (_, i) => [`Item ${i + 1}`, "1", "₦50", "₦50"]),
      totals: [
        ["Subtotal", 5000],
        ["VAT", 375],
        ["Amount due", 5375, true],
      ],
      thanks: THANKS,
      ...extra,
    },
    co
  );

test("pages break between rows: nothing lost, nothing over the footer, totals never alone", () => {
  for (const [name, extra] of Object.entries({
    invoice: {},
    note: { notes: "Please check the artwork before we print. ".repeat(6) },
    delivery: { title: "Delivery note", number: "DN-1", totals: [], sign: ["Handed over by", "Received by"] },
    receipt: { title: "Receipt", number: "RCT-1" },
  }))
    for (let n = 1; n <= 90; n++) {
      const pages = read(invoice(n, extra)),
        rows = pages.map((p) => words(p).filter((t) => /^Item \d+$/.test(t)));
      assert.deepEqual(
        rows.flat(),
        Array.from({ length: n }, (_, i) => `Item ${i + 1}`)
      );
      if (n > 1) assert.ok(rows.at(-1).length >= 1, `${name} with ${n} rows: the last page has no rows`);
      if (n > 3) assert.ok(rows.at(-1).length >= 2, `${name} with ${n} rows: only one row on the last page`);
      pages.slice(1).forEach((p) => {
        assert.ok(words(p)[1 - 0] !== undefined && words(p).some((t) => t.endsWith(", continued")));
        assert.ok(words(p).includes("Description"), "the table's head is repeated");
      });
      assert.ok(pages.at(-1).foot.some((t) => t.text.endsWith(`Page ${pages.length} of ${pages.length}`)));
    }
});
test("a description longer than a page runs on, and a very long note keeps every word", () => {
  const long = Array.from({ length: 900 }, (_, i) => `word${i}`).join(" ");
  for (const p of [
    invoice(1, {
      rows: [
        ["Before", "1", "₦1", "₦1"],
        [long, "1", "₦50", "₦50"],
        ["After", "1", "₦1", "₦1"],
      ],
    }),
    invoice(30, { notes: long }),
  ]) {
    const all = read(p).flatMap(words).join(" ");
    for (let i = 0; i < 900; i += 1) assert.match(all, new RegExp(`word${i}\\b`));
  }
});
test("lists: the total stays with the rows above it, signatures too", () => {
  const columns = ["Name", "Division", "Net pay"];
  for (let n = 1; n <= 80; n++) {
    const pages = read(
      listPaper(
        {
          title: "Pay run",
          lead: "December",
          private: true,
          columns,
          left: [0, 1],
          rows: [
            ...Array.from({ length: n }, (_, i) => [`Item ${i + 1}`, "Prints", "₦1"]),
            totalRow(columns, { 2: "₦80" }),
          ],
        },
        co
      )
    );
    const last = words(pages.at(-1));
    assert.ok(last.includes("Total") && last.includes("Approved by") && last.some((t) => t.startsWith("Item ")));
  }
});
test("a payslip is always one piece of paper", () => {
  const slip = (n) =>
    payslipPaper(
      {
        name: "Hauwa Ɗanƙwairo",
        position: "Printer",
        label: "December 2026",
        payDate: "28 Dec 2026",
        bank: "Jaiz Bank, ending 1234",
        earnings: Array.from({ length: n }, (_, i) => [`Item ${i + 1}`, "₦1"]),
        deductions: [["Tax", "₦1"]],
        gross: "₦9",
        taken: "₦1",
        net: "₦8",
        url: "https://zulhaco.test/v",
      },
      co
    );
  for (let n = 1; n <= 18; n++) {
    const p = read(slip(n));
    assert.equal(p.length, 1, `${n} lines`);
    assert.ok(words(p[0]).includes("Net pay") && words(p[0]).includes(`Item ${n}`));
  }
});
test("slip and labels: as long as needed, one label for each package", () => {
  const base = {
    division: "prints",
    number: "RCT-1",
    when: "today",
    name: "Amina",
    total: 100,
    before: 0,
    amount: 50,
    left: 50,
  };
  const s = (n) =>
    renderPaper(
      slipPaper(
        {
          ...base,
          method: "Cash",
          url: "https://zulhaco.test/v",
          code: "ABCD 1234",
          items: Array.from({ length: n }, () => ({ description: "Flyers", qty: 1, unitPrice: 50 })),
        },
        co
      )
    )
      .toString("latin1")
      .match(/MediaBox ?\[0 0 ([\d.]+) ([\d.]+)\]/);
  const [, w, short] = s(1),
    [, , tall] = s(40);
  assert.equal(Math.round((w / 72) * 25.4), 80);
  assert.ok(Number(tall) > Number(short) + 300);
  const l = labelPaper(
    { world: "aid", ref: "ZG-AI-2027-0001", url: "https://zulhaco.test/a", lines: [["Client", "A"]] },
    3,
    co
  );
  assert.equal(
    renderPaper(l)
      .toString("latin1")
      .match(/\/Type ?\/Page\b/g).length,
    3
  );
});
test("contacts follow the division, and files are named after the paper", () => {
  const p = invoice(1);
  assert.equal(p.contact.email, "prints@zulhaco.test");
  assert.equal(p.contact.web, "prints.zulhaco.test");
  assert.equal(p.file, "Zulhaco-Prints_Invoice_INV-2027-0014.pdf");
  assert.equal(listPaper({ title: "Assets", columns: ["A"], rows: [] }, co).contact.email, "contact@zulhaco.test");
});
test("words wrap inside their column, even one long word", () => {
  for (const l of wrap(`short ${"x".repeat(300)} end`, "r", 9, 40)) assert.ok(textWidth(l, "r", 9) <= 40.01);
});
