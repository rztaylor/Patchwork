import test from "node:test";
import assert from "node:assert/strict";
import { dragPosition, FOCUS_STEP, FOCUS_STEP_SHIFT, focusReadout, focusToPosition, focusWhere, formatFocus, nudgeFocus, nudgePosition, positionToFocus, visibleFraction } from "../src/core/focus.ts";

const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("visibleFraction: only the overflowing axis is cropped", () => {
  assert.deepEqual(visibleFraction(2, 1), { x: 0.5, y: 1 });     // wide image in a square cell
  assert.deepEqual(visibleFraction(0.5, 1), { x: 1, y: 0.5 });   // tall image in a square cell
  assert.deepEqual(visibleFraction(1.5, 1.5), { x: 1, y: 1 });   // same shape
  assert.deepEqual(visibleFraction(NaN, 1), { x: 1, y: 1 });
});

test("default focus (50,50) is object-position 50% 50% for every shape", () => {
  for (const [ia, ca] of [[2, 1], [0.5, 1], [1.5, 1.5], [4, 0.7]] as const) {
    const p = focusToPosition({ x: 50, y: 50 }, ia, ca);
    near(p.x, 50); near(p.y, 50);
  }
});

test("an axis with no overflow always stays at 50", () => {
  const p = focusToPosition({ x: 10, y: 90 }, 2, 1); // wide image, square cell: only x can move
  near(p.y, 50);
});

test("focus near an edge is clamped so the picture still covers the cell", () => {
  // Image twice as wide as the cell: the window is half the width. Focus at 10% cannot be centred.
  near(focusToPosition({ x: 10, y: 50 }, 2, 1).x, 0);
  near(focusToPosition({ x: 90, y: 50 }, 2, 1).x, 100);
  // Focus at 25% is exactly where the window's centre can reach the left edge.
  near(focusToPosition({ x: 25, y: 50 }, 2, 1).x, 0);
  near(focusToPosition({ x: 50, y: 50 }, 2, 1).x, 50);
  near(focusToPosition({ x: 37.5, y: 50 }, 2, 1).x, 25);
});

test("the same focal point is kept in view in cells of different shapes", () => {
  // Subject at 30% across a wide image. In a square cell (window 0.5) and a tall cell (window 0.25) the
  // visible window must contain 30% of the image width.
  for (const ca of [1, 0.5]) {
    const v = visibleFraction(2, ca).x;
    const p = focusToPosition({ x: 30, y: 50 }, 2, ca).x;
    const left = (p / 100) * (1 - v);
    assert.ok(left <= 0.3 + 1e-9 && 0.3 <= left + v + 1e-9, `cell aspect ${ca}`);
  }
});

test("positionToFocus is the inverse of focusToPosition inside the reachable range", () => {
  for (const f of [{ x: 40, y: 50 }, { x: 60, y: 50 }, { x: 50, y: 50 }]) {
    const back = positionToFocus(focusToPosition(f, 2, 1), 2, 1);
    near(back.x, f.x); near(back.y, f.y);
  }
  // Out of reach: comes back clamped to the nearest reachable centre.
  near(positionToFocus(focusToPosition({ x: 5, y: 50 }, 2, 1), 2, 1).x, 25);
});

test("dragPosition: dragging the picture right shows more of its left (position decreases)", () => {
  near(dragPosition(50, 40, 200), 30);
  near(dragPosition(50, -40, 200), 70);
  near(dragPosition(10, 100, 200), 0);   // clamped
  near(dragPosition(50, 80, 0), 50);     // no overflow: cannot move
});

test("formatFocus rounds to whole percentages and clamps", () => {
  assert.equal(formatFocus({ x: 33.4, y: 66.6 }), "33,67");
  assert.equal(formatFocus({ x: -5, y: 120 }), "0,100");
});

test("nudgeFocus: an arrow key moves the focus point by 1, with Shift by 10, the same in both dialogs", () => {
  assert.equal(FOCUS_STEP, 1);
  assert.equal(FOCUS_STEP_SHIFT, 10);
  const from = { x: 50, y: 50 };
  assert.deepEqual(nudgeFocus(from, "ArrowLeft", false), { x: 49, y: 50 });
  assert.deepEqual(nudgeFocus(from, "ArrowRight", false), { x: 51, y: 50 });
  assert.deepEqual(nudgeFocus(from, "ArrowUp", false), { x: 50, y: 49 });
  assert.deepEqual(nudgeFocus(from, "ArrowDown", false), { x: 50, y: 51 });
  assert.deepEqual(nudgeFocus(from, "ArrowLeft", true), { x: 40, y: 50 });
  assert.deepEqual(nudgeFocus(from, "ArrowRight", true), { x: 60, y: 50 });
  assert.deepEqual(nudgeFocus(from, "ArrowUp", true), { x: 50, y: 40 });
  assert.deepEqual(nudgeFocus(from, "ArrowDown", true), { x: 50, y: 60 });
});

test("nudgeFocus: stays on the picture, lands on whole percentages and ignores other keys", () => {
  assert.deepEqual(nudgeFocus({ x: 0, y: 100 }, "ArrowLeft", false), { x: 0, y: 100 });
  assert.deepEqual(nudgeFocus({ x: 0, y: 100 }, "ArrowDown", true), { x: 0, y: 100 });
  assert.deepEqual(nudgeFocus({ x: 95, y: 4 }, "ArrowRight", true), { x: 100, y: 4 });
  assert.deepEqual(nudgeFocus({ x: 95, y: 4 }, "ArrowUp", true), { x: 95, y: 0 });
  assert.deepEqual(nudgeFocus({ x: 33.4, y: 66.6 }, "ArrowRight", false), { x: 34, y: 67 });
  assert.equal(nudgeFocus({ x: 50, y: 50 }, "Enter", false), null);
  assert.equal(nudgeFocus({ x: 50, y: 50 }, "a", true), null);
});

test("nudgePosition: the Position view's picture moves by the same step of the focus point", () => {
  // A 2:1 picture in a square frame: half of it shows, so the focus point runs from 25 to 75 across.
  const centre = { x: 50, y: 50 };
  const right = nudgePosition(centre, "ArrowRight", false, 2, 1)!;
  near(positionToFocus(right, 2, 1).x, 51);
  near(right.x, 52);
  assert.equal(right.y, 50);
  near(positionToFocus(nudgePosition(centre, "ArrowLeft", true, 2, 1)!, 2, 1).x, 40);
  // Ten presses are ten steps: nothing is lost to rounding on the way.
  let p = centre;
  for (let k = 0; k < 10; k++) p = nudgePosition(p, "ArrowRight", false, 2, 1)!;
  near(positionToFocus(p, 2, 1).x, 60, 1e-6);
});

test("nudgePosition: stops at the picture's edge, and does nothing along an axis that is not cropped", () => {
  assert.deepEqual(nudgePosition({ x: 100, y: 50 }, "ArrowRight", true, 2, 1), { x: 100, y: 50 });
  assert.deepEqual(nudgePosition({ x: 4, y: 50 }, "ArrowLeft", true, 2, 1), { x: 0, y: 50 });
  assert.deepEqual(nudgePosition({ x: 50, y: 50 }, "ArrowDown", true, 2, 1), { x: 50, y: 50 });
  assert.deepEqual(nudgePosition({ x: 50, y: 50 }, "ArrowRight", true, 0.5, 1), { x: 50, y: 50 });
  near(positionToFocus(nudgePosition({ x: 50, y: 50 }, "ArrowDown", false, 0.5, 1)!, 0.5, 1).y, 51);
  // A key along the other axis leaves the cropped one exactly where a drag put it.
  assert.deepEqual(nudgePosition({ x: 33.3, y: 50 }, "ArrowDown", false, 2, 1), { x: 33.3, y: 50 });
  assert.equal(nudgePosition({ x: 50, y: 50 }, "Tab", false, 2, 1), null);
});

test("nudgePosition: a picture whose shape is not known yet stays where it is, never NaN", () => {
  for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) {
    assert.deepEqual(nudgePosition({ x: 50, y: 50 }, key, true, NaN, 1), { x: 50, y: 50 });
  }
});

test("the focus point is described in one way", () => {
  assert.equal(focusWhere({ x: 33.4, y: 66.6 }), "33% across, 67% down");
  assert.equal(focusReadout({ x: 33.4, y: 66.6 }), "Focus point: 33% across, 67% down");
  assert.equal(focusReadout({ x: 0, y: 100 }), "Focus point: 0% across, 100% down");
});
