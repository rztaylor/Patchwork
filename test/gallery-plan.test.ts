import test from "node:test";
import assert from "node:assert/strict";
import { planGallery, plannedCellAspect, type GalleryPlan } from "../src/core/galleryPlan.ts";
import { layoutGalleryRows } from "../src/core/rows.ts";
import { dragPosition, focusToPosition, focusToWrite, nudgePosition, overflowPx, positionToFocus } from "../src/core/focus.ts";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const base = { gap: 8, maxPerRow: 4, rowHeight: 240 };

/** Every picture appears once, rows fill the width, and print shares add up. */
function checkPlan(plan: GalleryPlan, n: number, width: number, gap: number) {
  assert.deepEqual(plan.rows.flatMap((r) => r.cells.map((c) => c.index)), Array.from({ length: n }, (_, i) => i));
  for (const r of plan.rows) {
    near(r.cells.reduce((s, c) => s + c.width, 0) + gap * (r.cells.length - 1), width * r.fill, 1e-6);
    assert.ok(r.fill > 0 && r.fill <= 1);
    near(r.cells.reduce((s, c) => s + c.share, 0), 1);
    for (const c of r.cells) near(c.aspect, c.width / r.height);
    near(r.heightShare, r.height / r.cells.reduce((s, c) => s + c.width, 0));
  }
  near(plan.height, plan.rows.reduce((s, r) => s + r.height, 0) + gap * Math.max(0, plan.rows.length - 1));
}

test("a plan follows the justified rows and adds cell shapes, print shares and height", () => {
  const aspects = [1.5, 0.67, 1.33, 1.78, 1, 0.75];
  const plan = planGallery({ aspects, width: 900, ...base });
  const rows = layoutGalleryRows(aspects, { width: 900, ...base });
  assert.deepEqual(plan.rows.map((r) => r.cells.map((c) => c.index)), rows.map((r) => r.indices));
  assert.deepEqual(plan.rows.map((r) => r.height), rows.map((r) => r.height));
  checkPlan(plan, aspects.length, 900, base.gap);
  assert.equal(plan.bands, 0);
});

test("a crop gives its picture's cell the crop's shape, even before the picture loads", () => {
  const plan = planGallery({ aspects: [NaN, 1.5, 1.5], crops: [1, undefined, undefined], width: 800, ...base });
  checkPlan(plan, 3, 800, base.gap);
  // The row holds them all, so each cell keeps its shape: the square one is square.
  assert.equal(plan.rows.length, 1);
  near(plannedCellAspect(plan, 0)!, 1);
  near(plannedCellAspect(plan, 1)!, 1.5);
  // Without the crop the unknown picture takes the fallback shape instead.
  const uncropped = planGallery({ aspects: [NaN, 1.5, 1.5], width: 800, ...base });
  assert.notEqual(plannedCellAspect(uncropped, 0)!.toFixed(3), "1.000");
});

test("a row is cropped when the height cap applies, and its cells are narrower than the pictures", () => {
  // Two portraits alone would fill the width far above the cap: the row stops at 1.6 times the target.
  const plan = planGallery({ aspects: [0.5, 0.5], width: 1000, gap: 8, maxPerRow: 4, rowHeight: 200 });
  assert.equal(plan.rows.length, 1);
  near(plan.rows[0].height, 320);
  for (const c of plan.rows[0].cells) assert.ok(c.aspect > 0.5, "the cell is wider than the portrait, so it is cropped");
  // Only slightly: the row stops short of the width, and print keeps it that share of the page.
  for (const c of plan.rows[0].cells) near(c.aspect, 0.5 / 0.9);
  near(plan.rows[0].fill, (2 * (0.5 * 320) / 0.9 + 8) / 1000);
  checkPlan(plan, 2, 1000, 8);
});

test("rows that fill the width have a fill of 1", () => {
  const plan = planGallery({ aspects: [1.5, 0.67, 1.33, 1.78, 1, 0.75], width: 900, ...base });
  for (const r of plan.rows) assert.equal(r.fill, 1);
});

test("captions underneath give a band only to rows that have one", () => {
  const aspects = [1.5, 1.5, 1.5, 1.5, 1.5, 1.5];
  const plan = planGallery({ aspects, width: 700, ...base, hasCaption: (i) => i === 5 });
  assert.ok(plan.rows.length >= 2);
  assert.deepEqual(plan.rows.map((r) => r.band), plan.rows.map((r) => r.cells.some((c) => c.index === 5)));
  assert.equal(plan.bands, 1);
  // The band is added below the pictures: the rows and height are the same as without captions.
  const plain = planGallery({ aspects, width: 700, ...base });
  assert.deepEqual(plan.rows.map((r) => r.height), plain.rows.map((r) => r.height));
  assert.equal(plan.height, plain.height);
  // No caption function (captions not underneath): no bands even if pictures have captions.
  assert.equal(planGallery({ aspects, width: 700, ...base }).bands, 0);
});

test("narrow widths still place every picture, filling each row", () => {
  const aspects = [1.5, 0.67, 1.33, 1.78, 1, 0.75, 2.4];
  for (const width of [120, 240, 390]) {
    const plan = planGallery({ aspects, width, ...base });
    checkPlan(plan, aspects.length, width, base.gap);
    for (const r of plan.rows) for (const c of r.cells) assert.ok(c.width > 0 && c.aspect > 0, `${width}px`);
  }
});

test("an empty gallery has no rows and no height", () => {
  const plan = planGallery({ aspects: [], width: 800, ...base });
  assert.deepEqual(plan.rows, []);
  assert.equal(plan.height, 0);
  assert.equal(plannedCellAspect(plan, 0), undefined);
});

test("the Position view's cell shape is the page's, for every picture", () => {
  const aspects = [1.5, 0.67, 1.33, 1.78, 1, 0.75, 2.4, 0.8];
  const crops = [undefined, 1, undefined, undefined, 16 / 9, undefined, undefined, 3 / 4];
  for (const width of [390, 768, 1100]) {
    const plan = planGallery({ aspects, crops, width, ...base });
    for (const r of plan.rows) for (const c of r.cells) near(plannedCellAspect(plan, c.index)!, c.width / r.height);
  }
});

test("overflow is along the axis where the picture is longer than its frame", () => {
  // A 2:1 picture in a 1:1 frame of 100 px: 200 px wide, 100 px past the frame.
  assert.deepEqual(overflowPx(2, 1, 100, 100), { x: 100, y: 0 });
  // A 1:2 picture in the same frame: 200 px tall.
  assert.deepEqual(overflowPx(0.5, 1, 100, 100), { x: 0, y: 100 });
  // Same shape: nothing overflows.
  assert.deepEqual(overflowPx(1.5, 1.5, 150, 100), { x: 0, y: 0 });
  // Not known yet.
  assert.deepEqual(overflowPx(NaN, 1, 100, 100), { x: 0, y: 0 });
  assert.deepEqual(overflowPx(2, 1, 0, 100), { x: 0, y: 0 });
  assert.deepEqual(overflowPx(2, 1, 100, 0), { x: 0, y: 0 });
});

test("an arrow-key nudge moves only along an axis that overflows, within 0 to 100", () => {
  const wide = { x: 100, y: 0 };
  assert.deepEqual(nudgePosition({ x: 50, y: 50 }, 8, 8, wide), { x: 58, y: 50 });
  assert.deepEqual(nudgePosition({ x: 98, y: 50 }, 8, 0, wide), { x: 100, y: 50 });
  assert.deepEqual(nudgePosition({ x: 1, y: 50 }, -2, 0, wide), { x: 0, y: 50 });
  assert.deepEqual(nudgePosition({ x: 50, y: 50 }, 0, -2, { x: 0, y: 40 }), { x: 50, y: 48 });
  assert.deepEqual(nudgePosition({ x: 50, y: 50 }, 2, 2, { x: 0, y: 0 }), { x: 50, y: 50 });
});

test("a drag across the whole overflow moves the position from one end to the other", () => {
  near(dragPosition(100, 100, 100), 0);
  near(dragPosition(0, -100, 100), 100);
  near(dragPosition(50, 10, 0), 50);
});

test("the focus value written: none for the centre, nothing when unchanged", () => {
  assert.equal(focusToWrite({ x: 50, y: 50 }, undefined), undefined, "centre, no focus yet: no edit");
  assert.equal(focusToWrite({ x: 50.4, y: 49.6 }, undefined), undefined, "rounds to the centre");
  assert.equal(focusToWrite({ x: 50, y: 50 }, { x: 20, y: 80 }), null, "back to the centre removes it");
  assert.equal(focusToWrite({ x: 20, y: 80 }, { x: 20, y: 80 }), undefined, "unchanged");
  assert.equal(focusToWrite({ x: 20.2, y: 79.8 }, { x: 20, y: 80 }), undefined, "unchanged once rounded");
  assert.equal(focusToWrite({ x: 0, y: 100 }, undefined), "0,100", "an edge");
  assert.equal(focusToWrite({ x: -5, y: 105 }, { x: 0, y: 100 }), undefined, "clamped to the same edge");
  assert.equal(focusToWrite({ x: 30, y: 50 }, { x: 20, y: 80 }), "30,50");
});

test("a focus saved in the Position view comes back as the same crop on the page", () => {
  const aspects = [2, 0.6, 1.4];
  const plan = planGallery({ aspects, width: 800, ...base });
  for (let i = 0; i < aspects.length; i++) {
    const cell = plannedCellAspect(plan, i)!;
    const position = { x: 30, y: 70 };
    const focus = positionToFocus(position, aspects[i], cell);
    const back = focusToPosition(focus, aspects[i], cell);
    // Along an axis that is not cropped the position is always centred; otherwise it round-trips.
    near(back.x, aspects[i] > cell + 1e-9 ? 30 : 50, 1e-6);
    near(back.y, aspects[i] < cell - 1e-9 ? 70 : 50, 1e-6);
  }
});
