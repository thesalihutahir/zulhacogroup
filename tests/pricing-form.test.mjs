import test from "node:test";
import assert from "node:assert/strict";
import { price } from "../lib/core/pricing.js";
import { asItem, gain, itemProblem, itemRow, priceView, ruleExample, ruleGroups } from "../lib/core/pricing-form.js";

const typed = {
  name: " A5 flyer ",
  division: "prints",
  sold: "number",
  cost: "120",
  prices: [
    { from: "1,000", each: "165" },
    { from: "100", each: "₦180.50" },
    { from: "", each: "" },
  ],
  options: [
    { label: "Folding", price: "15" },
    { label: " ", price: "9" },
  ],
  online: true,
};

test("the item form: empty rows go, quantities are put in order", () => {
  const it = asItem(typed);
  assert.equal(it.name, "A5 flyer");
  assert.deepEqual(it.prices, [
    { from: 100, each: 180.5 },
    { from: 1000, each: 165 },
  ]);
  assert.deepEqual(it.options, [{ label: "Folding", price: 15 }]);
  assert.equal(itemProblem(it), null);
  assert.equal(asItem({ ...typed, cost: "" }).cost, null);
});

test("what is missing is said in plain words", () => {
  assert.match(itemProblem(asItem({ name: "" })), /name/);
  assert.match(itemProblem(asItem({ name: "Mug", prices: [{ from: "1", each: "" }] })), /price/);
  const two = [
    { from: "", each: "5" },
    { from: "1", each: "4" },
  ];
  assert.match(itemProblem(asItem({ name: "Mug", prices: two })), /same quantity/);
});

test("what we make on each, and a loss", () => {
  assert.deepEqual(gain("180", "120", "number"), { ok: true, text: "You make ₦60 on each" });
  assert.deepEqual(gain("350", "220", "size"), { ok: true, text: "You make ₦130 on each sq ft" });
  assert.deepEqual(gain("100", "120.5", "number"), { ok: false, text: "You lose ₦20.50 on each" });
  assert.equal(gain("180", "", "number"), null);
});

test("list rows", () => {
  const it = asItem(typed);
  assert.deepEqual(itemRow(it), { sub: "From 100", value: "₦180.50", unit: "" });
  assert.equal(itemRow({ ...it, online: false }).sub, "From 100, not online");
  assert.equal(itemRow({ ...it, online: false }, false).sub, "From 100");
  assert.deepEqual(itemRow({ sold: "size", prices: [{ from: 1, each: 350 }] }), {
    sub: "By size",
    value: "₦350",
    unit: "a sq ft",
  });
});

test("the sums of a price add up to what the customer pays", () => {
  const v = priceView(
    price(asItem({ ...typed, prices: [{ from: "1", each: "165" }] }), 1000, { options: [0], urgent: true })
  );
  assert.deepEqual(
    v.rows.map((r) => [r.label, r.value]),
    [
      ["1,000 at ₦165", "₦165,000"],
      ["Folding, 1,000 at ₦15", "₦15,000"],
      ["Urgent, +20%", "₦36,000"],
    ]
  );
  assert.equal(v.total, "₦216,000");
  const b = { name: "Banner", sold: "size", prices: [{ from: 20, each: 350 }], options: [] };
  assert.deepEqual(priceView(price(b, 2, { size: { w: 6, h: 4 } })).rows, [
    { label: "2 of 6 × 4 ft", value: "48 sq ft" },
    { label: "Price", value: "₦350 a sq ft" },
  ]);
  assert.equal(priceView(price(b, 1, { size: { w: 2, h: 3 } })).warning, "The smallest order is 20 sq ft.");
});

test("seven rules, with a sum while typing", () => {
  const rows = ruleGroups({}).flatMap((g) => g.rows);
  assert.deepEqual(
    rows.map((r) => r.shown),
    ["+43%", "+25%", "+20%", "₦5,000", "70%", "₦50,000", "7 days"]
  );
  assert.equal(ruleExample(rows[0], "43"), "Something that costs us ₦1,000 is suggested at ₦1,430.");
  assert.equal(ruleExample(rows[4], "70"), "On a ₦100,000 job, ₦70,000 comes first.");
});
