import test from "node:test";
import assert from "node:assert/strict";
import { progress } from "../lib/core/metrics.js";
import { targetRows } from "../lib/kpis.js";

test("target rows: actual of target, bar width, done; no target", () => {
  const rows = targetRows(
    {
      actuals: { requests: 12, revenue: 250000, responseMinutes: 30 },
      targets: { requests: 10, revenue: 500000, responseMinutes: 60 },
    },
    progress
  );
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(by.requests.value, "12 of 10");
  assert.equal(by.requests.done, true);
  assert.equal(by.revenue.value, "₦250,000 of ₦500,000");
  assert.equal(by.revenue.progress, 50);
  assert.equal(by.responseMinutes.done, true); // lower is better
  assert.equal(by.orders.value, "– · no target");
  assert.equal(by.orders.progress, null);
});
