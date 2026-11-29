import test from "node:test";
import assert from "node:assert/strict";
import {
  zoomAt, clampPan, scaleFromWheel, classifySwipe, stepIndex, distance, midpoint, MAX_SCALE, MIN_SCALE,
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

test("stepIndex does not wrap", () => {
  assert.equal(stepIndex(0, 1, 3), 1);
  assert.equal(stepIndex(2, 1, 3), null);
  assert.equal(stepIndex(0, -1, 3), null);
  assert.equal(stepIndex(2, -1, 3), 1);
});

test("distance and midpoint", () => {
  near(distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.deepEqual(midpoint({ x: 0, y: 0 }, { x: 10, y: 20 }), { x: 5, y: 10 });
});
