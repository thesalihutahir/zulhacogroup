import test from "node:test";
import assert from "node:assert/strict";
import { lockOn } from "../lib/core/scan-frame.js";

const square = (x, y, s) => [
  { x, y },
  { x: x + s, y },
  { x: x + s, y: y + s },
  { x, y: y + s },
];

test("a code in the middle of the picture is in the middle of the box, at the picture's scale", () => {
  // 1280x720 in a 360x400 box is shown at 400/720, cropped left and right.
  const r = lockOn(square(540, 260, 200), { w: 1280, h: 720 }, { w: 360, h: 400 });
  assert.equal(Math.round(r.cx), 0);
  assert.equal(Math.round(r.cy), 0);
  assert.equal(Math.round(r.hw), Math.round((200 * 400) / 720 / 2 + 12));
  assert.equal(r.hw, r.hh);
});

test("a code to one side moves the frame there, and the frame never leaves the box", () => {
  const box = { w: 360, h: 400 };
  assert.ok(lockOn(square(700, 100, 100), { w: 1280, h: 720 }, box).cx > 0);
  for (const [x, y, s] of [
    [0, 0, 60],
    [1200, 640, 80],
    [0, 0, 720],
  ]) {
    const r = lockOn(square(x, y, s), { w: 1280, h: 720 }, box);
    assert.ok(Math.abs(r.cx) + r.hw <= 180 && Math.abs(r.cy) + r.hh <= 200, `${x},${y},${s}`);
  }
});

test("a far-away code still gets a frame big enough to see", () => {
  assert.equal(lockOn(square(640, 360, 4), { w: 1280, h: 720 }, { w: 360, h: 400 }).hw, 34);
});

test("without corners or a picture the frame stays where it is", () => {
  assert.equal(lockOn([], { w: 1, h: 1 }, { w: 1, h: 1 }), null);
  assert.equal(lockOn(undefined, { w: 1, h: 1 }, { w: 1, h: 1 }), null);
  assert.equal(lockOn(square(0, 0, 5), { w: 0, h: 0 }, { w: 360, h: 400 }), null);
});
