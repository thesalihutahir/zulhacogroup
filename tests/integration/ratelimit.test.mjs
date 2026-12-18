import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
const { overLimit } = await import("../../lib/rate-limit.js");

test("the shared limit counts across calls and resets in the next window", async () => {
  const t0 = Date.parse("2026-12-18T10:00:00Z"),
    w = 10 * 60000;
  const results = [];
  for (let i = 0; i < 4; i++) results.push(await overLimit("session:1.2.3.4", 3, w, t0 + i));
  assert.deepEqual(results, [false, false, false, true]);
  assert.equal(await overLimit("session:5.6.7.8", 3, w, t0), false, "another address has its own count");
  assert.equal(await overLimit("session:1.2.3.4", 3, w, t0 + w), false, "a new window starts again");
});

test("simultaneous attempts are all counted", async () => {
  const t0 = Date.parse("2026-12-18T11:00:00Z");
  const r = await Promise.all(Array.from({ length: 6 }, () => overLimit("mfa:9.9.9.9", 3, 60000, t0)));
  assert.equal(r.filter(Boolean).length, 3);
});
