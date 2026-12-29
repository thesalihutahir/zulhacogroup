// Every naira figure has its commas, and its kobo when there are any, on screen and while it is being typed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { grouped, koboText, moneyValue, naira, naira2, plainMoney, typedMoney } from "../lib/format.js";
import { toMinor } from "../lib/core/ledger.js";

test("amounts are written with commas, and with both kobo digits when there are any", () => {
  assert.equal(naira(23004756.75), "₦23,004,756.75");
  assert.equal(naira(1250.5), "₦1,250.50");
  assert.equal(naira(45000), "₦45,000");
  assert.equal(naira(-500.5), "−₦500.50");
  assert.equal(naira(0.1 + 0.2), "₦0.30");
  assert.equal(naira(1999.999), "₦2,000");
  assert.equal(naira("1,250.50"), "₦1,250.50");
  for (const nothing of [null, undefined, "", NaN, "abc", -0]) assert.equal(naira(nothing), "₦0");
  assert.equal(naira2(45000), "₦45,000.00");
  assert.equal(koboText(2300475675), "₦23,004,756.75");
  assert.equal(grouped(1250), "1,250");
});

test("a money box shows commas at every key and keeps what was typed", () => {
  const shown = [..."23004756.75"].map((_, i, all) => typedMoney(all.slice(0, i + 1).join("")));
  assert.deepEqual(shown.slice(3), [
    "2,300",
    "23,004",
    "230,047",
    "2,300,475",
    "23,004,756",
    "23,004,756.",
    "23,004,756.7",
    "23,004,756.75",
  ]);
  assert.equal(typedMoney("23,004,756.759"), "23,004,756.75");
  assert.equal(typedMoney("₦ 1,500 "), "1,500");
  assert.equal(typedMoney("."), "0.");
  assert.equal(typedMoney(""), "");
  assert.equal(typedMoney(1250.5), "1,250.50"); // a saved amount
  assert.equal(plainMoney("23,004,756.75"), "23004756.75");
});

test("typed kobo reaches the books exactly", () => {
  for (const [typed, kobo] of [
    ["23,004,756.75", 2300475675],
    ["0.29", 29],
    ["1,001.15", 100115],
    ["8.95", 895],
    ["9,999,999,999.99", 999999999999],
  ]) {
    assert.equal(toMinor(moneyValue(typed)), kobo);
    assert.equal(koboText(kobo), `₦${typed}`);
  }
});

test("nothing outside lib/format.js writes naira its own way", () => {
  const found = [];
  const look = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = `${dir}/${e.name}`;
      if (e.isDirectory()) look(path);
      else if (/\.jsx?$/.test(e.name) && path !== "lib/format.js" && !path.includes("/papers/assets/"))
        readFileSync(path, "utf8")
          .split("\n")
          .forEach((line, i) => {
            if (/₦"? ?\+|₦\$?\{|style: "currency"/.test(line))
              found.push(`${path}:${i + 1} use naira() from lib/format.js`);
          });
    }
  };
  ["app", "components", "lib"].forEach(look);
  // A money box is MoneyInput, never a plain text box with ₦ in its label or placeholder.
  const boxes = [];
  const forms = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = `${dir}/${e.name}`;
      if (e.isDirectory()) forms(path);
      else if (e.name.endsWith(".jsx"))
        for (const m of readFileSync(path, "utf8").matchAll(/<TextInput\b(?:(?!\/>)[\s\S])*?₦(?:(?!\/>)[\s\S])*?\/>/g))
          boxes.push(`${path}: use MoneyInput for ${m[0].match(/"[^"]*₦[^"]*"/)?.[0]}`);
    }
  };
  ["app", "components"].forEach(forms);
  assert.deepEqual([...found, ...boxes], []);
});
