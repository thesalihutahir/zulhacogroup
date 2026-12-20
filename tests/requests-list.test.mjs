import { test } from "node:test";
import assert from "node:assert/strict";
import { requestListRow, filterRequests, waitingTone } from "../lib/core/requests-list.js";

const s = { schedule: undefined, responseTargetMinutes: 60, warnAfterMinutes: 30 };

test("rows: source, waiting only for new requests without a reply", () => {
  const now = Date.UTC(2026, 11, 21, 10, 0); // Monday 11:00 in Lagos
  const a = requestListRow({ id: "a", status: "new", createdMs: now - 45 * 60000, contact: { name: "Amina" } }, s, now);
  assert.equal(a.source, "online");
  assert.equal(typeof a.waiting, "number");
  const b = requestListRow({ id: "b", status: "contacted", assisted: true, source: "phone", createdMs: now }, s, now);
  assert.equal(b.source, "phone");
  assert.equal(b.waiting, null);
  assert.equal(waitingTone({ waiting: 61, target: 60, warn: 30 }), "danger");
  assert.equal(waitingTone({ waiting: 31, target: 60, warn: 30 }), "warning");
  assert.equal(waitingTone({ waiting: 5, target: 60, warn: 30 }), "success");
});

test("filters: assisted means any source but online; search covers ref, name, phone, service", () => {
  const rows = [
    { ref: "ZG-1", name: "Amina", phone: "080", serviceTitle: "Flyers", source: "online", status: "new", division: "prints" },
    { ref: "ZG-2", name: "Musa", phone: "081", serviceTitle: "Banner", source: "walk-in", status: "quoted", division: "prints" },
  ];
  assert.deepEqual(filterRequests(rows, { source: "assisted" }).map((r) => r.ref), ["ZG-2"]);
  assert.deepEqual(filterRequests(rows, { q: "banner" }).map((r) => r.ref), ["ZG-2"]);
  assert.deepEqual(filterRequests(rows, { status: "new", division: "prints" }).map((r) => r.ref), ["ZG-1"]);
});
