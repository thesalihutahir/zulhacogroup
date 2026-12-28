import test from "node:test";
import assert from "node:assert/strict";
import {
  byDay,
  funnel,
  receivables,
  overdueOrders,
  revenueByDivision,
  slaStats,
  countBy,
  topN,
} from "../lib/core/metrics.js";

test("byDay buckets by Lagos day, oldest first", () => {
  const now = Date.parse("2026-03-10T12:00:00Z");
  const items = [{ t: now }, { t: now - 86400000 }, { t: now - 86400000 }, { t: now - 20 * 86400000 }];
  const r = byDay(items, (x) => x.t, 3, now);
  assert.deepEqual(
    r.map((x) => x.n),
    [0, 2, 1]
  );
});
test("funnel counts distinct quoted and accepted requests", () => {
  const reqs = [
    { id: "a", status: "converted" },
    { id: "b", status: "new" },
  ];
  const quotes = [
    { requestId: "a", status: "accepted" },
    { requestId: "a", status: "superseded" },
    { requestId: "b", status: "sent" },
    { requestId: "c", status: "draft" },
  ];
  const f = funnel(reqs, quotes);
  assert.equal(f.quoted, 2);
  assert.equal(f.accepted, 1);
  assert.equal(f.converted, 1);
  assert.equal(f.rate, 50);
});
test("receivables only count active orders and never go negative", () => {
  const orders = [
    { status: "in_production", total: 1000, paid: 400 },
    { status: "completed", total: 500, paid: 0 },
    { status: "confirmed", total: 100, paid: 300 },
  ];
  assert.equal(receivables(orders), 600);
});
test("overdue orders are active orders past their due date", () => {
  const orders = [
    { status: "ready", dueDate: "2026-03-01" },
    { status: "completed", dueDate: "2026-03-01" },
    { status: "ready", dueDate: "2026-04-01" },
    { status: "ready" },
  ];
  assert.equal(overdueOrders(orders, "2026-03-10").length, 1);
});
test("revenue groups payments by order division within the window", () => {
  const pays = [
    { orderId: "o1", amount: 100, at: 10 },
    { orderId: "o1", amount: 50, at: 20 },
    { orderId: "o2", amount: 70, at: 20 },
    { orderId: "o2", amount: 999, at: 1 },
  ];
  assert.deepEqual(revenueByDivision(pays, { o1: "prints", o2: "aid" }, 5), { prints: 150, aid: 70 });
});
test("sla stats find overdue unanswered requests", () => {
  const sched = {
    0: null,
    1: [540, 1020],
    2: [540, 1020],
    3: [540, 1020],
    4: [540, 1020],
    5: [540, 750],
    6: [540, 1020],
  };
  const created = Date.parse("2026-03-10T08:00:00Z"); // 09:00 WAT Tuesday
  const now = created + 40 * 60000;
  const s = slaStats(
    [
      { status: "new", createdMs: created },
      { status: "contacted", createdMs: created, firstResponseMs: created + 600000 },
    ],
    sched,
    30,
    now
  );
  assert.equal(s.waiting, 1);
  assert.equal(s.overdue, 1);
  assert.equal(s.avgFirstResponse, 10);
});
test("topN sorts counts", () => {
  assert.deepEqual(
    topN(
      countBy(["a", "b", "a"], (x) => x),
      1
    ),
    [["a", 2]]
  );
});

import { monthBounds, monthActuals, progress, currentMonth } from "../lib/core/metrics.js";
test("monthBounds covers one Lagos month", () => {
  const [a, b] = monthBounds("2026-03");
  assert.equal(new Date(a + 3600000).toISOString().slice(0, 10), "2026-03-01");
  assert.equal(new Date(b + 3600000).toISOString().slice(0, 10), "2026-04-01");
  assert.equal(currentMonth(Date.parse("2026-03-15T10:00:00Z")), "2026-03");
});
test("monthActuals counts only the division and month", () => {
  const [a] = monthBounds("2026-03"),
    inside = a + 86400000,
    outside = a - 86400000;
  const requests = [
    { division: "prints", createdMs: inside, firstResponseMs: inside + 600000 },
    { division: "prints", createdMs: outside },
    { division: "aid", createdMs: inside },
  ];
  const orders = [
    { id: "o1", division: "prints", createdAt: inside },
    { id: "o2", division: "aid", createdAt: inside },
  ];
  const payments = [
    { orderId: "o1", amount: 500, at: inside },
    { orderId: "o2", amount: 900, at: inside },
    { orderId: "o1", amount: 50, at: outside },
  ];
  const quotes = [
    { division: "prints", createdAt: inside, status: "accepted" },
    { division: "prints", createdAt: inside, status: "sent" },
  ];
  const r = monthActuals({ requests, orders, payments, quotes, division: "prints", month: "2026-03" });
  assert.deepEqual(r, { requests: 1, orders: 1, revenue: 500, responseMinutes: 10, quoteAcceptRate: 50 });
});
test("progress handles normal and lower-is-better metrics", () => {
  assert.equal(progress(50, 100), 50);
  assert.equal(progress(150, 100), 100);
  assert.equal(progress(10, 30, true), 100);
  assert.equal(progress(60, 30, true), 50);
  assert.equal(progress(null, 5), null);
});

import { attributionStats } from "../lib/core/metrics.js";
test("attribution stats credit requests, wins and order value to a source", () => {
  const reqs = [
    { id: "a", status: "converted", attribution: { source: "instagram" } },
    { id: "b", status: "new", attribution: { source: "instagram" } },
    { id: "c", status: "new", attribution: { source: "google" } },
    { id: "d", status: "new" },
  ];
  const orders = [
    { requestId: "a", total: 1000 },
    { requestId: "a", total: 500 },
  ];
  const r = attributionStats(reqs, orders, (x) => x.attribution?.source);
  assert.deepEqual(r[0], { key: "instagram", requests: 2, won: 1, value: 1500 });
  assert.equal(r.length, 2);
});

import { leaveDays, overlaps, balance } from "../lib/core/leave.js";
test("leave counts only working days from the schedule", () => {
  const sched = {
    0: null,
    1: [540, 1020],
    2: [540, 1020],
    3: [540, 1020],
    4: [540, 1020],
    5: [540, 750],
    6: [540, 1020],
  };
  assert.equal(leaveDays("2026-03-09", "2026-03-15", sched), 6); // Mon-Sun, Sunday is closed
  assert.equal(leaveDays("2026-03-15", "2026-03-15", sched), 0);
  assert.equal(leaveDays("2026-03-10", "2026-03-09", sched), 0);
});
test("leave overlap and balance", () => {
  assert.ok(overlaps({ start: "2026-03-01", end: "2026-03-05" }, { start: "2026-03-05", end: "2026-03-09" }));
  assert.ok(!overlaps({ start: "2026-03-01", end: "2026-03-04" }, { start: "2026-03-05", end: "2026-03-09" }));
  const leaves = [
    { type: "annual", status: "approved", start: "2026-02-01", days: 5 },
    { type: "annual", status: "pending", start: "2026-03-01", days: 9 },
    { type: "annual", status: "approved", start: "2025-12-01", days: 7 },
  ];
  assert.equal(balance({ id: "annual", daysPerYear: 20 }, leaves, 2026), 15);
  assert.equal(balance({ id: "annual", daysPerYear: null }, leaves, 2026), null);
});

import { daysUntil, dueStep, nextDue, filingState, FILING_STEPS } from "../lib/core/reminders.js";
test("days until a deadline", () => {
  assert.equal(daysUntil("2026-03-31", "2026-03-01"), 30);
  assert.equal(daysUntil("2026-03-01", "2026-03-01"), 0);
  assert.equal(daysUntil("2026-02-27", "2026-03-01"), -2);
});
test("reminders fire once per step and never repeat", () => {
  // Added five days before the date: one reminder, not the 14 and 30 day ones on the next days.
  assert.equal(dueStep(5, FILING_STEPS, []), 7);
  assert.equal(dueStep(5, FILING_STEPS, [7]), null);
  assert.equal(dueStep(45, FILING_STEPS), null);
  assert.equal(dueStep(30, FILING_STEPS), 30);
  assert.equal(dueStep(30, FILING_STEPS, [30]), null);
  assert.equal(dueStep(10, FILING_STEPS, [30]), 14); // missed the 14-day mark: send it now, once
  assert.equal(dueStep(10, FILING_STEPS, [30, 14]), null);
  assert.equal(dueStep(0, FILING_STEPS, [30, 14, 7, 1]), 0);
});
test("overdue items are reminded weekly", () => {
  const now = Date.parse("2026-03-10T10:00:00Z");
  assert.equal(dueStep(-3, FILING_STEPS, [], 0, now), "overdue");
  assert.equal(dueStep(-3, FILING_STEPS, [], now - 3 * 86400000, now), null);
  assert.equal(dueStep(-9, FILING_STEPS, [], now - 8 * 86400000, now), "overdue");
});
test("recurring filings roll forward and state is labelled", () => {
  assert.equal(nextDue("2026-01-31", "monthly"), "2026-02-28");
  assert.equal(nextDue("2028-01-31", "monthly"), "2028-02-29");
  assert.equal(nextDue("2026-12-15", "monthly"), "2027-01-15");
  assert.equal(nextDue("2026-11-30", "quarterly"), "2027-02-28");
  assert.equal(nextDue("2026-05-15", "quarterly"), "2026-08-15");
  assert.equal(nextDue("2026-05-15", "annual"), "2027-05-15");
  assert.equal(nextDue("2026-05-15", "none"), null);
  assert.equal(filingState({ status: "filed", dueDate: "2020-01-01" }, "2026-03-01"), "filed");
  assert.equal(filingState({ status: "open", dueDate: "2026-02-01" }, "2026-03-01"), "overdue");
  assert.equal(filingState({ status: "open", dueDate: "2026-03-20" }, "2026-03-01"), "soon");
  assert.equal(filingState({ status: "open", dueDate: "2026-09-20" }, "2026-03-01"), "upcoming");
});
