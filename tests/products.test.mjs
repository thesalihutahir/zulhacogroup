import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { productsOf, usualProducts } from "../lib/core/products.js";
import { MOVED_SERVICES, OFFER } from "../lib/core/offer.js";
import { asItem, itemProblem } from "../lib/core/pricing-form.js";
import { pagePictures } from "../lib/core/site-pictures.js";
import { slugify } from "../lib/format.js";

const site = JSON.parse(readFileSync(new URL("../lib/site.json", import.meta.url)));
const row = (x) => ({
  division: "prints",
  group: "packaging",
  sold: "number",
  cost: 90,
  prices: [{ from: 1, each: 120 }],
  options: [],
  online: true,
  images: [],
  ...x,
});

test("a service's page shows its own online products, pictures first, and never a cost or a price", () => {
  const got = productsOf(
    [
      row({ id: "a", name: "Food box" }),
      row({ id: "b", name: "Paper bag", images: ["https://x/1"], prices: [{ from: 100, each: 90 }] }),
      row({ id: "c", name: "Hidden", online: false }),
      row({ id: "d", name: "Flyer", group: "printed-materials" }),
      row({ id: "e", name: "Shirt box", division: "apparel" }),
      { id: "f", name: "Old item", division: "prints", materialPerUnit: 5 },
    ],
    "prints",
    "packaging"
  );
  assert.deepEqual(got, [
    { id: "b", name: "Paper bag", images: ["https://x/1"], least: "Smallest order: 100" },
    { id: "a", name: "Food box", images: [], least: "" },
  ]);
});

test("the Prints groups, their pages and the old addresses agree", () => {
  const prints = site.divisions.find((d) => d.slug === "prints").services;
  assert.deepEqual(
    prints,
    OFFER.map((o) => o.name)
  );
  for (const o of OFFER) assert.equal(slugify(o.name), o.slug);
  for (const to of Object.values(MOVED_SERVICES)) assert.ok(OFFER.some((o) => o.slug === to));
  assert.equal(usualProducts("prints", "packaging").length, 5);
  assert.deepEqual(usualProducts("apparel", "packaging"), []);
});

test("an online item needs a page to show on; four pictures at most", () => {
  const groups = [{ slug: "packaging", title: "Packaging" }],
    it = asItem({ ...row({ name: "Bag" }), group: "", images: ["1", "2", "", "3", "4", "5"] });
  assert.deepEqual(it.images, ["1", "2", "3", "4"]);
  assert.match(itemProblem(it, groups), /where customers find it/);
  assert.equal(itemProblem({ ...it, online: false }, groups), null);
  assert.equal(itemProblem({ ...it, group: "packaging" }, groups), null);
  assert.equal(itemProblem(it), null);
});

test("a replaced home page picture shows in its place, the rest stay", () => {
  const p = pagePictures("group", { "group-2": "https://x/new", "group-3": "" });
  assert.deepEqual([p[1].src, p[1].own], ["https://x/new", true]);
  assert.ok(p[2].src.startsWith("/images/work/") && !p[2].own);
});
