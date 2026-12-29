import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { cardForNext, serviceCard, shareImage, SHARE_CARDS } from "../lib/core/share.js";
import { slugify } from "../lib/format.js";

const site = JSON.parse(readFileSync(new URL("../lib/site.json", import.meta.url)));
const DIR = new URL("../public/share/", import.meta.url);

test("every card has its picture: a JPG of 1200 x 630 that WhatsApp accepts", () => {
  assert.deepEqual(
    readdirSync(DIR).sort(),
    Object.keys(SHARE_CARDS)
      .map((n) => `${n}.jpg`)
      .sort()
  );
  for (const n of Object.keys(SHARE_CARDS)) {
    const f = new URL(`${n}.jpg`, DIR),
      b = readFileSync(f);
    assert.ok(statSync(f).size < 300 * 1024, `${n} is too heavy`);
    let at = 2;
    while (!(b[at + 1] >= 0xc0 && b[at + 1] <= 0xc2)) at += 2 + b.readUInt16BE(at + 2);
    assert.deepEqual([b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)], [1200, 630], n);
  }
});

test("each division and each starting service has its own card", () => {
  for (const d of site.divisions) {
    assert.equal(SHARE_CARDS[d.slug].world, d.slug);
    for (const title of d.services)
      assert.equal(serviceCard({ slug: slugify(title), title, division: d.slug }), slugify(title));
  }
  // added or renamed by staff: the division's picture, never one with the old words
  assert.equal(serviceCard({ slug: "stickers", title: "Stickers", division: "prints" }), "prints");
  assert.equal(
    serviceCard({ slug: "business-commercials", title: "TV adverts", division: "multimedia" }),
    "multimedia"
  );
});

test("pictures are named on the main address, and an unknown card is the group's", () => {
  assert.match(
    shareImage("prints", "https://zulhacogroup.com").url,
    /^https:\/\/zulhacogroup\.com\/share\/prints\.jpg\?v=\d+$/
  );
  assert.match(shareImage("nothing", "https://zulhacogroup.com").url, /\/group\.jpg/);
});

test("a customer's link opened signed out keeps its own card", () => {
  assert.equal(cardForNext("/account/jobs/ZP-1"), "job");
  assert.equal(cardForNext("/account/jobs/ZP-1/quote"), "quote");
  assert.equal(cardForNext("/invoice/INV-1/pay"), "pay");
  assert.equal(cardForNext("/invoice/INV-1"), "invoice");
  assert.equal(cardForNext("/account"), null);
});
