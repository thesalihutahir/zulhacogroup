import test from "node:test";
import assert from "node:assert/strict";
import { jobRows, jobChips, filterJobs, itemsSummary, shortDay } from "../lib/core/jobs-list.js";
import { readCode, codeText, receiptMessage } from "../lib/core/counter.js";

const now = Date.parse("2026-12-28T09:00:00Z");
const reqs = [
  {
    id: "a",
    ref: "ZG-PR-2026-0001",
    status: "new",
    contact: { name: "Fatima", phone: "0803 111 2222" },
    serviceTitle: "Wedding cards",
    createdMs: 5,
  },
  {
    id: "b",
    ref: "ZG-PR-2026-0002",
    status: "quoted",
    quoteTotal: 24000,
    summary: "60 stickers",
    contact: { name: "Musa" },
    createdMs: 4,
  },
  { id: "c", ref: "ZG-PR-2026-0003", status: "converted", contact: { name: "Amina" }, createdMs: 3 },
  { id: "d", ref: "ZG-PR-2026-0004", status: "converted", contact: { name: "Hidden" }, createdMs: 2 },
  { id: "e", ref: "ZG-PR-2026-0005", status: "lost", contact: { name: "Gone" }, createdMs: 1 },
];
const orders = [
  {
    id: "o3",
    requestId: "c",
    ref: "ZG-PR-2026-0003",
    status: "in_production",
    total: 90000,
    paid: 45000,
    dueDate: "2026-12-27",
    customer: { name: "Amina" },
    summary: "500 flyers",
  },
  {
    id: "o9",
    requestId: "z",
    ref: "ZG-PR-2026-0009",
    status: "completed",
    total: 10,
    paid: 10,
    customer: { name: "Old" },
    createdAt: 9,
  },
];

test("one row per job, on one of the seven steps", () => {
  const rows = jobRows(reqs, orders, now);
  assert.deepEqual(
    rows.map((r) => [r.name, r.step]),
    [
      ["Old", "done"], // its request is not in the list: still shown, once
      ["Fatima", "request"],
      ["Musa", "quote"],
      ["Amina", "production"],
      ["Gone", "stopped"], // d became an order this person may not see: left out, not shown on a wrong step
    ]
  );
  const amina = rows[3];
  assert.deepEqual(
    [amina.total, amina.owed, amina.late, amina.dueLabel, amina.what],
    [90000, 45000, true, "Sun 27 Dec", "500 flyers"]
  );
  assert.equal(rows[1].total, null); // no price yet
  assert.equal(rows[2].total, 24000);
});

test("chips count open jobs, search reaches finished ones", () => {
  const rows = jobRows(reqs, orders, now),
    chips = Object.fromEntries(jobChips(rows).map((c) => [c.label, c.badge]));
  assert.deepEqual(chips, {
    All: 3,
    Request: 1,
    Quote: 1,
    Payment: 0,
    Design: 0,
    "In Production": 1,
    Ready: 0,
    Done: 0,
    Stopped: 0,
  });
  assert.equal(filterJobs(rows).length, 3);
  assert.deepEqual(
    filterJobs(rows, { step: "done" }).map((r) => r.name),
    ["Old"]
  );
  assert.deepEqual(
    filterJobs(rows, { q: "old" }).map((r) => r.name),
    ["Old"]
  );
  assert.deepEqual(
    filterJobs(rows, { q: "08031112" }).map((r) => r.name),
    ["Fatima"]
  );
  assert.equal(filterJobs(rows, { q: "zzz" }).length, 0);
});

test("what a job is, in a few words", () => {
  assert.equal(itemsSummary([{ qty: 1000, description: "A5 flyers" }]), "1,000 A5 flyers");
  assert.equal(
    itemsSummary([
      { qty: 1, description: "Design", kind: "design" },
      { qty: 2, description: "Banner" },
      { qty: 1, description: "Stand" },
    ]),
    "2 Banner + 1 more"
  );
  assert.equal(shortDay("2026-12-30"), "Wed 30 Dec");
  assert.equal(shortDay("next week"), "next week");
});

test("codes are read however they arrive", () => {
  assert.deepEqual(readCode("https://zulhacogroup.com/v/o/ZG-PR-2026-0001/K7M4PX2R"), {
    kind: "o",
    key: "ZG-PR-2026-0001",
    sig: "K7M4PX2R",
  });
  assert.equal(readCode("/v/r/INV-2026-0001/K7M4PX2R").kind, "r");
  assert.deepEqual(readCode("zg-pr-2026-0001 · k7m4px2r"), { kind: "o", key: "ZG-PR-2026-0001", sig: "K7M4PX2R" });
  assert.deepEqual(readCode("k7m4 px2r"), { kind: "", key: "", sig: "K7M4PX2R" });
  assert.equal(readCode("hello"), null);
  assert.equal(readCode("K7M4PX2"), null);
  assert.equal(codeText("K7M4PX2R"), "K7M4 PX2R");
  const m = receiptMessage({
    name: "Amina Bello",
    amount: 45000,
    owed: 45000,
    ref: "X",
    what: "500 flyers",
    code: "K7M4 PX2R",
    link: "https://l",
  });
  assert.match(m, /Hello Amina, we received ₦45,000 for 500 flyers/);
  assert.match(m, /Still to pay: ₦45,000/);
  assert.match(m, /K7M4 PX2R/);
});
