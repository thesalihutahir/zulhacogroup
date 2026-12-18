import { test } from "node:test";
import assert from "node:assert/strict";
import { placePanel } from "../lib/core/place.js";

const view = { w: 1440, h: 900 };
test("a menu anchored at the far left of the sidebar footer stays on screen and opens upwards", () => {
  const t = { left: 16, right: 56, top: 840, bottom: 880 };
  const p = placePanel(t, { w: 220, h: 300 }, view, { align: "end" });
  assert.ok(p.left >= 8, "not cut off on the left");
  assert.ok(p.up && p.top + 300 <= t.top);
});
test("a menu near the right edge shifts left; one with room below opens below", () => {
  const p = placePanel({ left: 1400, right: 1430, top: 20, bottom: 60 }, { w: 220, h: 200 }, view, { align: "start" });
  assert.equal(p.left, 1440 - 8 - 220);
  assert.equal(p.up, false);
  assert.equal(p.top, 68);
});
