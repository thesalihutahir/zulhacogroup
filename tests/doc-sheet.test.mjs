import test from "node:test";
import assert from "node:assert/strict";
import { sheetData, typeOf } from "../lib/core/doc-sheet.js";

const company = { legal: "Zulhaco Horizon Ltd", rc: "RC 1", email: "a@b.c", phones: ["1", "2"] };

test("sheet data: type, stamp, title size, file name, footer", () => {
  const s = sheetData({ division: "prints", title: "Receipt", number: "RCT-2026-0001", boxes: [] }, company);
  assert.equal(s.world, "prints");
  assert.equal(s.type, "receipt");
  assert.equal(s.stamp, "PAID");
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
  assert.equal(typeOf("Credit note"), "credit");
});
