import test from "node:test";
import assert from "node:assert/strict";
import { price, roundUp, quoteLine } from "../lib/core/pricing.js";

const jotter = {
  name: "Branded jotter (A5)",
  materialPerUnit: 400,
  labourPerUnit: 50,
  setupCost: 0,
  overheadPct: 10,
  profitPct: 40,
  marketPerUnit: 700,
  minQty: 50,
  options: [{ label: "Gold foil logo", costPerUnit: 120 }],
};

test("prices the user's 100-jotter example close to the ₦70k they charge", () => {
  const p = price(jotter, 100);
  assert.equal(p.cost, 49500); // (400+50) × 100 = 45,000 + 10% overheads
  assert.equal(p.unitPrice, 693);
  assert.equal(p.total, 69300);
  assert.equal(p.profit, 19800);
  assert.equal(p.marginPct, 28.57);
  assert.equal(p.market, 70000);
  assert.deepEqual(p.warnings, []);
});

test("options, setup and rounding", () => {
  const p = price({ ...jotter, setupCost: 5000 }, 100, { options: [0], rules: { unitRoundTo: 50 } });
  assert.equal(p.breakdown.options, 12000);
  assert.equal(p.breakdown.setup, 5000);
  assert.equal(p.cost, (45000 + 12000 + 5000) * 1.1);
  assert.equal(p.unitPrice % 50, 0);
  assert.ok(p.total >= p.cost * 1.4);
  assert.deepEqual(quoteLine(jotter, p), {
    description: "Branded jotter (A5), Gold foil logo",
    qty: 100,
    unitPrice: p.unitPrice,
  });
});

test("warnings: below minimum quantity, margin and far from market", () => {
  const p = price(jotter, 10, { rules: { minMarginPct: 35 } });
  assert.ok(p.warnings.some((w) => w.includes("smallest order")));
  assert.ok(p.warnings.some((w) => w.includes("below the 35% minimum")));
  const dear = price({ ...jotter, profitPct: 100 }, 100);
  assert.ok(dear.warnings.some((w) => w.includes("above the market")));
});

test("never rounds down and handles empty input", () => {
  assert.equal(roundUp(101, 50), 150);
  assert.equal(roundUp(100, 50), 100);
  const z = price({}, 0);
  assert.equal(z.total, 0);
  assert.equal(z.unitPrice, 0);
});
