import test from "node:test";
import assert from "node:assert/strict";
import { price } from "../lib/core/pricing.js";
import { asItem, rulesForm, rulesFromForm, priceView, productRow, sampleQty } from "../lib/core/pricing-form.js";

test("product form round trip and list row", () => {
  const it = asItem({
    name: " Jotter ",
    division: "prints",
    unit: "",
    materialPerUnit: "1,200",
    labourPerUnit: "100",
    setupCost: "",
    overheadPct: "",
    profitPct: "30",
    marketPerUnit: "",
    minQty: "50",
    options: [
      { label: "Foil", costPerUnit: "50" },
      { label: " ", costPerUnit: "9" },
    ],
  });
  assert.equal(it.name, "Jotter");
  assert.equal(it.unit, "pcs");
  assert.equal(it.materialPerUnit, 1200);
  assert.equal(it.overheadPct, null);
  assert.equal(it.profitPct, 30);
  assert.equal(it.options.length, 1);
  assert.equal(sampleQty(it), 100);
  const p = price(it, 100, {});
  const row = productRow(it, p);
  assert.match(row.subtitle, /^cost ₦[\d,.]+ per pcs · profit 30%$/);
  assert.equal(row.forQty, "for 100 pcs");
  const v = priceView(p);
  assert.ok(v.rows.some((r) => r.label === "Materials"));
  assert.match(v.each, /each × 100$/);
});

test("rules form round trip keeps the values", () => {
  const f = rulesForm({});
  const back = rulesFromForm(f);
  const again = rulesForm(back);
  assert.deepEqual(again, f);
});
