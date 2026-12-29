import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN_NAV, navItemsFor, parentOf, sectionOf, settingsRows } from "../lib/nav.js";
import { hoursRows, replyWithin } from "../lib/core/hours-view.js";

test("the Settings screen is one short list", () => {
  const label = (caps) => settingsRows(navItemsFor({}, {}, { can: (_, c) => caps(c) })).map((i) => i.label);
  assert.deepEqual(
    label(() => true),
    ["Staff and positions", "Company details", "Payments and invoices", "Rules and limits", "Website", "Records"]
  );
  assert.deepEqual(
    label((c) => c === "hr:staff_view"),
    ["Staff details"]
  );
  assert.deepEqual(
    label(() => false),
    []
  );
});
test("every settings page goes back to the list it is on", () => {
  assert.equal(parentOf("/admin/content/services"), "/admin/settings/website");
  assert.equal(parentOf("/admin/settings/divisions"), "/admin/settings/website");
  assert.equal(parentOf("/admin/activity"), "/admin/settings/records");
  assert.equal(parentOf("/admin/people"), "/admin/settings"); // some people open it without the Staff page
  for (const p of ["company", "payments", "rules", "website", "records"])
    assert.equal(parentOf(`/admin/settings/${p}`), "/admin/settings");
  assert.equal(parentOf("/admin/settings"), null);
  assert.equal(sectionOf("/admin/settings/records"), "settings");
  for (const i of ADMIN_NAV.filter((x) => x.section === "settings")) assert.equal(sectionOf(i.href), "settings");
});
test("opening hours in words", () => {
  const w = [540, 1020];
  assert.deepEqual(hoursRows({ 0: null, 1: w, 2: w, 3: w, 4: w, 5: [540, 750], 6: w }), [
    ["Monday to Thursday", "9:00 AM to 5:00 PM"],
    ["Friday", "9:00 AM to 12:30 PM"],
    ["Saturday", "9:00 AM to 5:00 PM"],
    ["Sunday", "Closed"],
  ]);
  assert.deepEqual(hoursRows({}), [["Monday to Sunday", "Closed"]]);
});
test("how soon we answer, in the same words everywhere", () => {
  assert.equal(replyWithin(30), "within 30 minutes in working hours");
  assert.equal(replyWithin(60), "within an hour in working hours");
  assert.equal(replyWithin(90), "within 90 minutes in working hours");
  assert.equal(replyWithin(120), "within 2 hours in working hours");
});
