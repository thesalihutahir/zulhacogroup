import { test } from "node:test";
import assert from "node:assert/strict";
import { homeBlocks, systemBlocks, arranged } from "../lib/core/home-blocks.js";

const DIV = { prints: "Prints", group: "General" };
const settings = {
  schedule: undefined, // the normal opening hours
  responseTargetMinutes: 60,
  warnAfterMinutes: 30,
  quoteTier1Limit: 100000,
  donationsEnabled: false,
};
const base = {
  settings,
  requests: [],
  orders: [],
  quotes: [],
  payments: [],
  donations: [],
  orderDivision: {},
  may: {},
};

test("queue: unassigned and mine, with the same labels as the website", () => {
  const data = {
    ...base,
    requests: [
      { id: "a", ref: "R1", status: "new", division: "prints", contact: { name: "Ada" }, createdMs: Date.now() },
      { id: "b", ref: "R2", status: "contacted", division: "prints", assignedTo: "u1", contact: { name: "Bo" } },
    ],
  };
  const b = homeBlocks("queue", data, DIV, "u1");
  assert.deepEqual(
    b.figures.map((f) => [f.label, f.value]),
    [
      ["Unassigned new requests", 1],
      ["Assigned to me", 1],
      ["Overdue", 0],
    ]
  );
  assert.equal(b.panels[0].body.rows[0].href, "/admin/jobs/a");
  assert.equal(b.panels[0].body.rows[0].text, "Ada · Prints");
  assert.equal(b.panels[1].body.rows[0].right.badge.label, "Contacted");
});

test("group shows money figures only to those who may see them", () => {
  const b = homeBlocks("group", base, DIV, "u1");
  assert.ok(!b.figures.some((f) => f.label === "Cash received, last 30 days"));
  const m = homeBlocks("group", { ...base, may: { payments: true, orders: true } }, DIV, "u1");
  assert.ok(m.figures.some((f) => f.label === "Cash received, last 30 days"));
  assert.ok(m.panels.some((p) => p.title === "Overdue orders"));
  assert.equal(b.attention.length, 2);
});

test("arranged keeps the person's order and puts new items last", () => {
  const items = [{ label: "A" }, { label: "B" }, { label: "C" }];
  assert.deepEqual(
    arranged(items, ["C", "A"]).map((i) => i.label),
    ["C", "A", "B"]
  );
  assert.equal(arranged(items, null), items);
});

test("an email that failed days ago no longer makes System health red", () => {
  const now = Date.UTC(2026, 11, 29),
    at = (hours) => ({ at: now - hours * 3600000, status: "failed 1 of 2" }),
    count = (notifications) =>
      systemBlocks({ sys: { health: {}, pendingFiles: 0, notifications, activity: [] }, settings: {} }, now).figures.at(
        -1
      );
  assert.equal(count([at(1), at(30)]).value, 1);
  assert.equal(count([at(30)]).tone, "");
});
