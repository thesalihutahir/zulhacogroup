import test from "node:test";
import assert from "node:assert/strict";
import {
  price,
  priceItem,
  roundUp,
  quoteLines,
  pricingRules,
  DEFAULT_PRICING_RULES,
  depositDue,
  overrideNeeded,
  sizeText,
  suggestedPrice,
  withoutCost,
} from "../lib/core/pricing.js";
import { overrideStatus, strictest, spendStep, evaluateSpend } from "../lib/core/approvals.js";

const flyer = {
  name: "A5 flyer, both sides",
  division: "prints",
  sold: "number",
  cost: 120,
  prices: [
    { from: 100, each: 180 },
    { from: 1000, each: 165 },
  ],
  options: [{ label: "Folding", price: 15 }],
  online: true,
};
const banner = {
  name: "Flex banner",
  sold: "size",
  cost: 220,
  prices: [{ from: 1, each: 350 }],
  options: [{ label: "Metal eyelets", price: 1000 }],
};

test("the typed price is the price, cheaper from the next quantity up", () => {
  assert.deepEqual([price(flyer, 100).unitPrice, price(flyer, 100).total], [180, 18000]);
  assert.equal(price(flyer, 999).unitPrice, 180);
  assert.equal(price(flyer, 1000).total, 165000);
  assert.deepEqual([price(flyer, 50).unitPrice, price(flyer, 50).tooSmall], [180, 100]);
  assert.equal(price(flyer, 100).tooSmall, null);
});

test("extras and urgent go on top", () => {
  const p = price(flyer, 1000, { options: [0] });
  assert.deepEqual([p.unitPrice, p.total], [180, 180000]);
  const u = price(flyer, 100, { urgent: true });
  assert.deepEqual([u.unitPrice, u.total], [216, 21600]);
  assert.equal(
    quoteLines(flyer, price(flyer, 100, { options: [0], urgent: true }))[0].description,
    "A5 flyer, both sides, Folding, urgent (under 48 hours)"
  );
});

test("by size: two banners of 6 by 4 feet at 350 a square foot", () => {
  const p = price(banner, 2, { size: { w: 6, h: 4 } });
  assert.deepEqual([p.area, p.unitPrice, p.total], [48, 8400, 16800]);
  const [l] = quoteLines(banner, p);
  assert.equal(l.description, "Flex banner, 6 × 4 ft");
  assert.deepEqual([l.qty, l.size], [2, { w: 6, h: 4 }]);
  assert.equal(l.floorUnitPrice, 6600); // 220 + 25%, 24 square feet
  // extras are for each banner, not each square foot
  assert.equal(price(banner, 2, { size: { w: 6, h: 4 }, options: [0] }).total, 18800);
  // bigger orders count square feet
  const many = { ...banner, prices: [...banner.prices, { from: 100, each: 300 }] };
  assert.equal(price(many, 5, { size: { w: 5, h: 4 } }).unitPrice, 6000);
  // no size yet: no price, even with an extra
  assert.equal(price(banner, 2, { options: [0] }).unitPrice, 0);
  assert.equal(sizeText({ w: 2.5, h: 3 }), "2.5 × 3 ft");
});

test("the suggested price is a round figure, 43% over our cost", () => {
  assert.deepEqual(
    [85, 120, 1000, 12000].map((c) => suggestedPrice(c)),
    [125, 175, 1450, 17200]
  );
  assert.equal(suggestedPrice(""), 0);
  assert.equal(suggestedPrice(100, { suggestPct: 50 }), 150);
});

test("rules: saved values win, empty ones keep the default, overheads and profit become one", () => {
  assert.deepEqual(pricingRules({}), { ...DEFAULT_PRICING_RULES });
  assert.equal(pricingRules({ overheadPct: 10, profitPct: 30 }).suggestPct, 43);
  assert.equal(pricingRules({ profitPct: 50 }).suggestPct, 65);
  assert.equal(pricingRules({ overheadPct: 10, profitPct: 30, suggestPct: 60 }).suggestPct, 60);
  assert.equal(pricingRules({ depositPct: "" }).depositPct, 70);
});

test("an item saved the old way keeps its price", () => {
  const old = {
    id: "j",
    name: "Jotter",
    division: "prints",
    materialPerUnit: 485,
    labourPerUnit: 0,
    minQty: 100,
    options: [{ label: "Foil", costPerUnit: 100 }],
  };
  const it = priceItem(old);
  assert.deepEqual(it.prices, [{ from: 100, each: 695 }]); // 485 + 10% + 30%, the total up to the next 500
  assert.deepEqual([it.cost, it.sold, it.online], [485, "number", true]);
  assert.deepEqual(it.options, [{ label: "Foil", price: 145 }]);
  assert.equal(price(old, 100).total, 69500);
  assert.equal(priceItem({ ...old, active: false }).online, false);
  assert.deepEqual(priceItem({ ...old, profitPct: 40 }).prices, [{ from: 100, each: 750 }]);
  // paid once per job: small orders cost more each
  const setup = priceItem({ ...old, minQty: 0, setupCost: 5000 }).prices;
  assert.equal(setup[0].from, 1);
  assert.ok(setup.every((p, i) => !i || (p.each < setup[i - 1].each && p.from > setup[i - 1].from)));
  assert.equal(priceItem(it), it);
});

test("staff who do not set prices get the lowest price, never the cost", () => {
  const it = withoutCost(flyer, {});
  assert.equal("cost" in it, false);
  assert.equal(it.lowest, 150);
  assert.equal(price(it, 100).floorUnit, 150);
  // nobody said what it costs us: any cut needs one director
  const [l] = quoteLines(flyer, price({ ...flyer, cost: null }, 100));
  assert.equal(l.floorUnitPrice, null);
  assert.equal(overrideNeeded({ ...l, unitPrice: 1 }), "director");
});

test("design is its own line with a 5,000 minimum", () => {
  const p = price(flyer, 100, { design: 3000 });
  assert.equal(p.jobTotal, 23000);
  assert.deepEqual(quoteLines(flyer, p)[1], {
    description: "Design",
    qty: 1,
    unitPrice: 5000,
    listUnitPrice: 5000,
    floorUnitPrice: 5000,
  });
});

test("deposits: full payment under ₦50,000, otherwise 70%", () => {
  assert.equal(depositDue(45000), 45000);
  assert.equal(depositDue(100000), 70000);
  assert.equal(depositDue(0), 0);
});

test("price cuts: below list needs a director, below the floor needs both and a reason", () => {
  const line = { unitPrice: 695, listUnitPrice: 695, floorUnitPrice: 606.25 };
  assert.equal(overrideNeeded(line), "none");
  assert.equal(overrideNeeded({ ...line, unitPrice: 650 }), "director");
  assert.equal(overrideNeeded({ ...line, unitPrice: 600 }), "both");
  assert.equal(overrideNeeded({ unitPrice: 10 }), "none"); // a typed line, not from the list
  assert.equal(strictest(["none", "both", "director"]), "both");

  const a = { uid: "a", director: true },
    b = { uid: "b", director: true },
    cfo = { uid: "c" };
  assert.equal(overrideStatus({ need: "director", actor: cfo, activeDirectors: 2 }).met, false);
  assert.equal(overrideStatus({ need: "director", actor: a, activeDirectors: 2 }).met, true);
  assert.equal(overrideStatus({ need: "both", actor: a, activeDirectors: 2 }).blocked, true);
  assert.equal(overrideStatus({ need: "both", actor: a, activeDirectors: 2, reason: "Bulk order" }).met, false);
  assert.equal(
    overrideStatus({ need: "both", actor: b, approvals: [a], activeDirectors: 2, reason: "Bulk order" }).met,
    true
  );
  // no directors marked yet: the rule waits and the normal approval applies
  assert.equal(overrideStatus({ need: "both", actor: cfo, activeDirectors: 0 }).met, true);
});

test("spending: either director to ₦50k, the CFO to ₦250k, both directors above or for equipment", () => {
  assert.equal(spendStep({ amount: 50000 }), "director");
  assert.equal(spendStep({ amount: 50001 }), "cfo");
  assert.equal(spendStep({ amount: 250001 }), "both");
  assert.equal(spendStep({ amount: 1000, category: "Equipment" }), "both");
  assert.equal(spendStep({ amount: 60000 }, { cfoUpTo: 50000, eitherDirectorUpTo: 70000 }), "director");

  const ceo = { uid: "ceo", director: true, assignments: [{ roleId: "ceo" }] },
    cfo = { uid: "cfo", director: true, assignments: [{ roleId: "cfo" }] },
    acct = { uid: "acc", assignments: [{ roleId: "accountant" }] };
  const e = (amount, extra = {}) => ({ amount, submittedBy: "x", category: "Rent", ...extra });
  assert.equal(evaluateSpend({ expense: e(40000), actor: ceo, activeDirectors: 2 }).completes, true);
  assert.equal(evaluateSpend({ expense: e(40000), actor: acct, activeDirectors: 2, canApprove: true }).ok, false);
  assert.equal(evaluateSpend({ expense: e(100000), actor: ceo, activeDirectors: 2 }).ok, false);
  assert.equal(evaluateSpend({ expense: e(100000), actor: cfo, activeDirectors: 2 }).completes, true);
  const big = evaluateSpend({ expense: e(400000), actor: ceo, activeDirectors: 2 });
  assert.equal(big.ok && big.completes, false);
  assert.equal(
    evaluateSpend({
      expense: e(400000, { approvals: [{ uid: "ceo", director: true }] }),
      actor: cfo,
      activeDirectors: 2,
    }).completes,
    true
  );
  assert.equal(evaluateSpend({ expense: e(400000, { submittedBy: "cfo" }), actor: cfo, activeDirectors: 2 }).ok, false);
  // before directors are marked, the old rule stands
  assert.equal(
    evaluateSpend({ expense: e(400000), actor: acct, activeDirectors: 0, canApprove: true }).completes,
    true
  );
});

test("never rounds down and handles empty input", () => {
  assert.equal(roundUp(101, 50), 150);
  assert.equal(roundUp(100, 50), 100);
  const z = price({}, 0);
  assert.deepEqual([z.total, z.unitPrice], [0, 0]);
});
