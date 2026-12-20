import { test } from "node:test";
import assert from "node:assert/strict";
import { todaySummary, requestRow, orderRow } from "../lib/core/app-shape.js";

const now = Date.parse("2026-12-20T10:00:00Z");
test("Today counts only what the person may see and lists the oldest new requests first", () => {
  const requests = [
    { id: "a", ref: "R1", status: "new", createdMs: 3, contact: { name: "Ada" } },
    { id: "b", ref: "R2", status: "new", createdMs: 1, contact: { name: "Bola" } },
    { id: "c", ref: "R3", status: "quoted", createdMs: 2 },
    { id: "d", ref: "R4", status: "lost", createdMs: 2 },
  ];
  const orders = [
    { id: "o1", status: "ready" },
    { id: "o2", status: "in_production", dueDate: "2026-12-01" },
    { id: "o3", status: "completed", dueDate: "2026-12-01" },
  ];
  const s = todaySummary({
    requests,
    orders,
    tasks: [{ id: "t", title: "Call", status: "todo" }],
    leads: [{ id: "l" }],
    unpaid: null,
    now,
  });
  const v = Object.fromEntries(s.tiles.map((t) => [t.key, t.value]));
  assert.deepEqual(v, { new: 2, open: 3, active: 2, ready: 1, overdue: 1, tasks: 1, callbacks: 1 });
  assert.deepEqual(
    s.needsReply.map((r) => r.ref),
    ["R2", "R1"]
  );
  assert.equal(s.myTasks.length, 1);
});

test("sections the person can't see are left out, not shown as zero", () => {
  const s = todaySummary({ tasks: [], now });
  assert.deepEqual(
    s.tiles.map((t) => t.key),
    ["tasks"]
  );
});

test("rows carry only phone-screen fields", () => {
  assert.equal(requestRow({ id: "x", contact: { name: "N", phone: "080" }, assisted: true }).source, "walk-in");
  assert.deepEqual(Object.keys(orderRow({ id: "o", total: "10", paid: 5 })).includes("total"), true);
  assert.equal(orderRow({ id: "o", total: "10", paid: 5 }).total, 10);
});

import { bearerToken } from "../lib/core/bearer.js";
test("the app's Bearer header is read; anything else is ignored", () => {
  const t = "eyJhbGciOiJIUzI1NiJ9.eyJ1aWQiOiJ4In0.sig_-abc";
  assert.equal(bearerToken(`Bearer ${t}`), t);
  assert.equal(bearerToken(`bearer ${t}`), t);
  assert.equal(bearerToken(`Basic ${t}`), null);
  assert.equal(bearerToken("Bearer short"), null);
  assert.equal(bearerToken(`Bearer ${t} extra`), null);
  assert.equal(bearerToken(null), null);
});
