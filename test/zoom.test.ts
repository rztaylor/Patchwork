import test from "node:test";
import assert from "node:assert/strict";
import {
  zoomAt, clampPan, scaleFromWheel, classifySwipe, stepIndex, distance, midpoint, MAX_SCALE, MIN_SCALE,
  isDoubleTap, DOUBLE_TAP_MS, DOUBLE_TAP_REACH,
} from "../src/core/zoom.ts";

const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("zoomAt keeps the point under the cursor fixed", () => {
  for (const [t, s1, s2, p] of [
    [{ x: 0, y: 0 }, 1, 2, { x: 100, y: 50 }],
    [{ x: 30, y: -20 }, 2, 3.5, { x: -80, y: 40 }],
    [{ x: -120, y: 60 }, 4, 1.5, { x: 10, y: 10 }],
  ] as const) {
    const t2 = zoomAt(t, s1, s2, p);
    // The image point under p before: q = (p - t) / s1. After zoom it must sit at the same place.
    const qx = (p.x - t.x) / s1, qy = (p.y - t.y) / s1;
    near(t2.x + s2 * qx, p.x);
    near(t2.y + s2 * qy, p.y);
  }
});

test("zoomAt about the centre does not move the image", () => {
  assert.deepEqual(zoomAt({ x: 0, y: 0 }, 1, 3, { x: 0, y: 0 }), { x: 0, y: 0 });
});

test("clampPan: image that fits stays centred", () => {
  assert.deepEqual(clampPan({ x: 50, y: -40 }, 1, { w: 400, h: 300 }, { w: 800, h: 600 }), { x: 0, y: 0 });
});

test("clampPan: zoomed image can move only until its edge meets the viewport edge", () => {
  const r = clampPan({ x: 500, y: -500 }, 3, { w: 400, h: 300 }, { w: 800, h: 600 });
  assert.deepEqual(r, { x: 200, y: -150 });
});

test("clampPan: axis that still fits is centred while the other can pan", () => {
  const r = clampPan({ x: 90, y: 90 }, 2, { w: 600, h: 100 }, { w: 800, h: 600 });
  assert.deepEqual(r, { x: 90, y: 0 });
});

test("scaleFromWheel: scrolls up to zoom in, down to zoom out, always within limits", () => {
  assert.ok(scaleFromWheel(1, -100, false) > 1);
  assert.ok(scaleFromWheel(2, 100, false) < 2);
  assert.equal(scaleFromWheel(1, 1000, false), MIN_SCALE);
  assert.equal(scaleFromWheel(5, -100000, true), MAX_SCALE);
  assert.ok(scaleFromWheel(1, -10, true) - 1 > scaleFromWheel(1, -10, false) - 1); // pinch is more sensitive
});

test("classifySwipe: horizontal swipes step, direction follows the finger", () => {
  assert.equal(classifySwipe(-120, 10, 200, 1), "next");
  assert.equal(classifySwipe(120, -10, 200, 1), "prev");
});

test("classifySwipe: ignores short, slow, diagonal or zoomed drags", () => {
  assert.equal(classifySwipe(-30, 0, 200, 1), null);
  assert.equal(classifySwipe(-200, 0, 900, 1), null);
  assert.equal(classifySwipe(-100, 90, 200, 1), null);
  assert.equal(classifySwipe(-200, 0, 200, 2), null);
});

test("classifySwipe: a long downward drag closes", () => {
  assert.equal(classifySwipe(10, 160, 300, 1), "close");
  assert.equal(classifySwipe(10, -160, 300, 1), null); // upward does nothing
});

test("classifySwipe: a swipe still counts at scale 1.01 and 700 ms, not beyond", () => {
  assert.equal(classifySwipe(-120, 0, 200, 1.01), "next");
  assert.equal(classifySwipe(-120, 0, 200, 1.0101), null);
  assert.equal(classifySwipe(-120, 0, 700, 1), "next");
  assert.equal(classifySwipe(-120, 0, 701, 1), null);
  assert.equal(classifySwipe(0, 160, 700, 1.01), "close");
  assert.equal(classifySwipe(0, 160, 701, 1), null);
});

test("classifySwipe: a sideways swipe needs 60 px and 1.5 times as much across as down", () => {
  assert.equal(classifySwipe(-60, 0, 200, 1), "next");
  assert.equal(classifySwipe(60, 0, 200, 1), "prev");
  assert.equal(classifySwipe(-59.9, 0, 200, 1), null);
  assert.equal(classifySwipe(59.9, 0, 200, 1), null);
  assert.equal(classifySwipe(-60, 40, 200, 1), "next");
  assert.equal(classifySwipe(60, -40, 200, 1), "prev");
  assert.equal(classifySwipe(-60, 40.1, 200, 1), null);
});

test("classifySwipe: closing needs 100 px down and 1.5 times as much down as across", () => {
  assert.equal(classifySwipe(0, 100, 200, 1), "close");
  assert.equal(classifySwipe(0, 99.9, 200, 1), null);
  assert.equal(classifySwipe(-100, 150, 200, 1), "close");
  assert.equal(classifySwipe(100, 150, 200, 1), "close");
  assert.equal(classifySwipe(100.1, 150, 200, 1), null);
  assert.equal(classifySwipe(0, -100, 200, 1), null);
});

test("stepIndex does not wrap", () => {
  assert.equal(stepIndex(0, 1, 3), 1);
  assert.equal(stepIndex(2, 1, 3), null);
  assert.equal(stepIndex(0, -1, 3), null);
  assert.equal(stepIndex(2, -1, 3), 1);
});

test("stepIndex reaches the first and last items exactly", () => {
  assert.equal(stepIndex(1, -1, 3), 0);
  assert.equal(stepIndex(1, 1, 3), 2);
  assert.equal(stepIndex(0, 1, 1), null);
  assert.equal(stepIndex(0, -1, 1), null);
});

test("distance and midpoint", () => {
  near(distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.deepEqual(midpoint({ x: 0, y: 0 }, { x: 10, y: 20 }), { x: 5, y: 10 });
});

test("isDoubleTap: a second tap soon and near the first, never the first alone (PAT-174)", () => {
  const first = { time: 1000, p: { x: 100, y: 100 } };
  assert.equal(isDoubleTap(null, first), false);
  assert.equal(isDoubleTap(first, { time: 1000 + DOUBLE_TAP_MS, p: { x: 100, y: 100 } }), true);
  assert.equal(isDoubleTap(first, { time: 1000 + DOUBLE_TAP_MS + 1, p: { x: 100, y: 100 } }), false);
  assert.equal(isDoubleTap(first, { time: 1100, p: { x: 100 + DOUBLE_TAP_REACH, y: 100 } }), true);
  assert.equal(isDoubleTap(first, { time: 1100, p: { x: 100 + DOUBLE_TAP_REACH, y: 101 } }), false);
  // Two taps in the same millisecond still count.
  assert.equal(isDoubleTap(first, { time: 1000, p: { x: 100, y: 100 } }), true);
  // A clock that went backwards is not a double-tap.
  assert.equal(isDoubleTap(first, { time: 999, p: { x: 100, y: 100 } }), false);
});
