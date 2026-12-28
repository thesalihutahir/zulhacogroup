import test from "node:test";
import assert from "node:assert/strict";
import { sheetData, typeOf } from "../lib/core/doc-sheet.js";

const company = { legal: "Zulhaco Horizon Ltd", rc: "RC 1", email: "a@b.c", domain: "co.com", phones: ["1", "2"] };

test("sheet data: type, stamp, title size, file name, footer", () => {
  const s = sheetData({ division: "prints", title: "Receipt", number: "RCT-2026-0001", boxes: [] }, company);
  assert.equal(s.world, "prints");
  assert.equal(s.type, "receipt");
  assert.equal(s.stamp, "RECEIVED");
  assert.equal(s.contact.email, "prints@co.com");
  assert.equal(s.contact.web, "prints.co.com");
  assert.equal(s.titleSize, "");
  assert.equal(s.fileName, "Zulhaco-Prints_Receipt_RCT-2026-0001.pdf");
  assert.equal(s.footLine, "Zulhaco Prints is a division of Zulhaco Horizon Ltd · RC 1");
  const g = sheetData(
    { division: "x", title: "Monthly report", type: "report", subtitle: "May 2026 · Draft", boxes: [] },
    company
  );
  assert.equal(g.world, "group");
  assert.equal(g.titleSize, "long");
  assert.equal(g.fileName, "Zulhaco-Group_Monthly-report_May-2026.pdf");
  assert.equal(g.to, null);
  assert.equal(g.contact.email, "contact@co.com");
  assert.equal(sheetData({ title: "Receipt", stamp: null }, company).stamp, null);
  assert.equal(typeOf("Credit note"), "credit");
});

test("documentData: rows as text, totals formatted, negatives with a minus", async () => {
  const { documentData } = await import("../lib/core/doc-sheet.js");
  const d = documentData(
    {
      division: "prints",
      title: "Invoice",
      rows: [["Flyers", 100, "₦50", "₦5,000"]],
      totals: [
        ["Subtotal", 5000],
        ["Paid", -2000],
        ["Amount due", 3000, true],
      ],
    },
    { legal: "Co Ltd", rc: "RC 1", email: "a@b.c", phones: [] },
    (n) => `₦${n}`
  );
  assert.deepEqual(d.rows, [["Flyers", "100", "₦50", "₦5,000"]]);
  assert.deepEqual(d.totals, [
    ["Subtotal", "₦5000", false],
    ["Paid", "−₦2000", false],
    ["Amount due", "₦3000", true],
  ]);
  assert.equal(d.sheet.world, "prints");
  assert.deepEqual(d.columns, ["Description", "Qty", "Unit price", "Amount"]);
});
