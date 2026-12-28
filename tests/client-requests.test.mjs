import test from "node:test";
import assert from "node:assert/strict";
import { openDivisions, quoteDivisions, requestLink, takesRequests } from "../lib/core/quote-divisions.js";
import { choicesFor, itemKey, requestSummary } from "../lib/core/request-form.js";
import { clientJob, happenings, heroOf, toPay } from "../lib/core/client-view.js";

test("request form divisions: only Prints until someone switches another on", () => {
  assert.deepEqual(openDivisions({}), ["prints"]);
  assert.deepEqual(openDivisions({ quoteDivisions: { prints: false, apparel: true } }), ["apparel"]);
  assert.equal(quoteDivisions({ quoteDivisions: { aid: "yes" } }).aid, false); // anything but true or false is ignored
  assert.ok(takesRequests({}, "group") && !takesRequests({}, "multimedia") && !takesRequests({}, "nonsense"));
  assert.equal(requestLink({}, "prints", { service: "flyers" }).href, "/request-quote?division=prints&service=flyers");
  assert.deepEqual(requestLink({}, "apparel"), { open: false, href: "/contact?division=apparel", label: "Contact us" });
});
test("request form: the price list's names, or the usual list while it is empty", () => {
  const items = [
    { id: "a", division: "prints", name: "Wedding card", active: true, minQty: "50", materialPerUnit: 90 },
    { id: "b", division: "prints", name: "Old thing", active: false },
    { id: "c", division: "apparel", name: "Cap" },
  ];
  assert.deepEqual(choicesFor("prints", items), [{ id: "a", name: "Wedding card", minQty: 50, priced: true }]); // no costs
  assert.ok(choicesFor("prints", []).some((c) => c.name === "Flyers" && !c.priced));
  assert.equal(itemKey("prints"), "product");
});
test("a request reads like a job", () => {
  assert.equal(requestSummary("Wedding card with envelope", 200), "200 wedding cards with envelope");
  assert.equal(requestSummary("Business cards", "1500"), "1,500 business cards");
  assert.equal(requestSummary("A5 flyer", 500), "500 A5 flyers");
  assert.equal(requestSummary("Banner 6 by 3 ft", 2), "2 banners 6 by 3 ft");
  assert.equal(requestSummary("Roll up stand", 1), "Roll up stand");
  assert.equal(requestSummary("Event coverage", 0), "Event coverage");
});

const now = Date.UTC(2026, 11, 28, 10);
const req = (id, x = {}) => ({
  id,
  ref: id.toUpperCase(),
  division: "prints",
  status: "new",
  summary: id,
  createdMs: now - 1e6,
  ...x,
});
test("account: the proof comes before everything else, then the price, then the payment", () => {
  const proof = clientJob(
    req("flyers"),
    { status: "proof_sent", total: 90000, paid: 45000, history: [] },
    null,
    [],
    now
  );
  const quote = clientJob(
    req("banner", { status: "quoted" }),
    null,
    { id: "q", status: "sent", total: 5000, validUntil: now + 1e6 },
    [],
    now
  );
  assert.ok(proof.proof && proof.owed === 45000);
  assert.equal(heroOf([quote, proof]).href, "/account/jobs/FLYERS/proof");
  assert.equal(heroOf([quote]).title, "Your price is ₦5,000");
  assert.equal(heroOf([]), null);
  const late = clientJob(
    req("banner", { status: "quoted" }),
    null,
    { id: "q", status: "sent", total: 5000, validUntil: now - 1 },
    [],
    now
  );
  assert.equal(late.quote, null); // a price that ran out cannot be accepted
});
test("account: what is left to pay opens the bill, and a finished job says so", () => {
  const inv = { number: "INV-1", status: "part_paid", total: 90000, paid: 45000, kind: "full", ref: "FLYERS" };
  const j = clientJob(
    req("flyers"),
    { status: "in_production", total: 90000, paid: 45000, history: [] },
    null,
    [inv],
    now
  );
  const [row] = toPay([j], []);
  assert.deepEqual(
    [row.title, row.sub, row.href],
    ["₦45,000 left", "Pay now or when you collect", "/invoice/INV-1/pay"]
  );
  const done = clientJob(
    req("cards"),
    { status: "completed", closedAt: Date.UTC(2026, 11, 4, 10), total: 1, paid: 1, history: [] },
    null,
    [],
    now
  );
  assert.deepEqual([done.sub, done.tone, done.open], ["Collected 4 Dec", "success", false]);
  assert.deepEqual(toPay([done], []), []);
});
test("account: what happened, newest first, without our internal steps", () => {
  const r = req("flyers", {
    history: [
      { at: 1, to: "new" },
      { at: 2, to: "converted" },
    ],
  });
  const list = happenings([
    [
      r,
      {
        history: [
          { at: 5, to: "proof_sent" },
          { at: 9, to: "in_production", visible: false },
        ],
      },
    ],
  ]);
  assert.deepEqual(
    list.map((h) => h.title),
    ["Your proof is ready to check", "We received your request"]
  );
});
