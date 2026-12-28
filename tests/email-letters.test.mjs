import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { KINDS, letterHtml } from "../lib/core/email-design.js";
import * as L from "../lib/core/email-letters.js";

const contact = {
  name: "Zulhaco Prints",
  legal: "Zulhaco Horizon Ltd",
  rc: "RC 1",
  address: "A",
  phones: ["09061753717"],
  email: "prints@x.com",
  web: "prints.x.com",
  pictures: "https://x.com/email",
};
const job = { division: "prints", name: "<b>Eve</b> X", ref: "ZG-1", href: "https://x.com/a?b=1&c=2" };

test("every picture an email can ask for exists", () => {
  for (const [kind, worlds] of Object.entries(KINDS))
    for (const w of worlds)
      assert.ok(existsSync(new URL(`../public/brand/email/${w}-${kind}.png`, import.meta.url)), `${w}-${kind}`);
});

test("what people type is never read as HTML", () => {
  const html = [
    L.newMessage({ ...job, said: "<script>1</script>" }),
    L.proofReady({ ...job, note: "<script>1</script>" }),
    L.news({ subject: "<script>", body: "<script>1</script>", stop: 'https://x.com/"><script>' }),
    L.quoteReady({ ...job, items: [{ description: "<script>", qty: 1, unitPrice: 5 }], total: 5, note: "<script>" }),
  ]
    .map((x) => letterHtml(x.letter, contact))
    .join("");
  assert.ok(!html.includes("<script"));
  assert.ok(!html.includes("<b>Eve"));
});

test("a long order shows three lines and what the rest adds up to", () => {
  const items = [1, 2, 3, 4, 5].map((n) => ({ description: `Item ${n}`, qty: 1, unitPrice: n * 100 }));
  assert.deepEqual(L.itemLines(items).at(-1), ["2 more items", "₦900"]);
  assert.equal(L.itemLines(items.slice(0, 4)).length, 4);
});

test("a ready job asks for the balance only when there is one", () => {
  assert.equal(L.jobReady({ ...job, balance: 0 }).letter.button.label, "See your collection code");
  assert.equal(
    L.jobReady({ ...job, balance: 500, payHref: "https://x.com/pay" }).letter.button.label,
    "Pay the balance"
  );
});
