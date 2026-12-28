import { test } from "node:test";
import assert from "node:assert/strict";
import { customerReminders } from "../lib/core/customer-reminders.js";
import { ADMIN_NAV, SECTIONS, navItemsFor, parentOf, sectionOf, sectionsFor } from "../lib/nav.js";
import { clientSection } from "../lib/client-nav.js";

const DAY = 86400000,
  now = Date.UTC(2027, 0, 20, 6),
  ago = (d) => now - d * DAY;
const at = (d, status, x = {}) => ({
  id: "o1",
  ref: "ZG-PR-2027-0001",
  customerEmail: "Amina@Example.com",
  summary: "500 flyers",
  status,
  history: [{ at: ago(d), to: status }],
  ...x,
});
const bill = (d, x = {}) => ({
  id: "i1",
  orderId: "o1",
  number: "INV-1",
  total: 20000,
  paid: 5000,
  createdMs: ago(d),
  ...x,
});
const run = (x) => customerReminders(x, now);

test("a proof is brought up again after 1, 3 and 7 days, once each", () => {
  assert.equal(run({ orders: [at(0.5, "proof_sent")] }).length, 0);
  const [a] = run({ orders: [at(1.1, "proof_sent")] });
  assert.deepEqual([a.email, a.kind, a.href], ["amina@example.com", "proof", "/account/jobs/ZG-PR-2027-0001/proof"]);
  const o = at(1.1, "proof_sent"),
    later = (d) => customerReminders({ orders: [o] }, now + d * DAY)[0]?.id;
  assert.equal(later(1), a.id); // the next day is still the same reminder, so it is not sent again
  assert.notEqual(later(2), a.id);
  assert.equal(later(20), later(6));
  assert.equal(later(40), undefined); // left alone for a month: a person follows up
  // A second proof starts again.
  assert.notEqual(run({ orders: [at(1.2, "proof_sent")] })[0].id, a.id);
});
test("paying: to start the job, when it is ready, and what is left after it", () => {
  const say = (o, i) => run({ orders: [o], invoices: i ? [i] : [] }).map((n) => [n.kind, n.title]);
  assert.deepEqual(say(at(9, "confirmed"), bill(1)), [["pay", "Pay ₦15,000 to start your job"]]);
  assert.deepEqual(say(at(9, "confirmed")), []); // no bill yet: nothing to ask for
  assert.deepEqual(say(at(9, "confirmed"), bill(3, { paid: 20000 })), []);
  assert.deepEqual(say(at(2, "ready"), bill(2)), [["ready", "Your job is ready to collect"]]);
  assert.match(run({ orders: [at(2, "ready")], invoices: [bill(2)] })[0].body, /₦15,000 left to pay/);
  assert.deepEqual(say(at(4, "completed", { closedAt: ago(4) }), bill(9)), [["owed", "₦15,000 left to pay"]]);
  assert.deepEqual(say(at(4, "on_hold"), bill(9)), []);
  assert.deepEqual(say(at(4, "in_production"), bill(9)), []);
});
test("only the newest open price is brought up, and nobody without an email", () => {
  const q = (v, x) => ({
    id: `q${v}`,
    version: v,
    requestId: "r1",
    ref: "R1",
    customerEmail: "a@b.c",
    total: v * 1000,
    sentAt: new Date(ago(3)).toISOString(),
    validUntil: now + DAY,
    ...x,
  });
  assert.deepEqual(
    run({ quotes: [q(2), q(1)] }).map((n) => n.body),
    ["R1: ₦2,000. Accept it so we can start."]
  );
  assert.equal(run({ quotes: [q(1, { validUntil: now - 1 })] }).length, 0);
  assert.equal(run({ quotes: [q(1, { customerEmail: null })] }).length, 0);
});

test("My Profile is its own place in the menu, for staff and customers", () => {
  const items = navItemsFor({}, {}, { can: () => false });
  assert.deepEqual(
    sectionsFor(items).map((s) => s.id),
    ["home", "settings", "me"]
  );
  assert.equal(SECTIONS.at(-1).label, "My Profile");
  assert.ok(!ADMIN_NAV.some((i) => ["/admin/security", "/admin/me/pay"].includes(i.href)));
  for (const p of ["/admin/me", "/admin/me/pay", "/admin/security", "/admin/pay/x"])
    assert.equal(sectionOf(p), "me", p);
  assert.deepEqual([sectionOf("/admin/money/send"), sectionOf("/admin/payroll/x")], ["money", "money"]);
  assert.deepEqual([parentOf("/admin/me"), parentOf("/admin/pay/x")], [null, "/admin/me"]);
  assert.equal(clientSection("/account/profile"), "profile");
});
