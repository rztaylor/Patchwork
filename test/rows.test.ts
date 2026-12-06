import test from "node:test";
import assert from "node:assert/strict";
import { partitionRows, fillHeight, layoutRows, layoutGalleryRows, type RowOptions } from "../src/core/rows.ts";

const base: RowOptions = { width: 800, gap: 6, targetHeight: 240, maxPerRow: 4 };
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const rowWidth = (r: { widths: number[] }, gap: number) => r.widths.reduce((a, b) => a + b, 0) + gap * (r.widths.length - 1);

test("partitionRows: equal landscapes split into balanced rows, larger first", () => {
  const split = (n: number) => partitionRows(Array(n).fill(1.5), 4, 1200, 6, 240);
  assert.deepEqual(split(2), [2]);
  assert.deepEqual(split(4), [4]);
  assert.deepEqual(split(5), [3, 2]);
  assert.deepEqual(split(7), [4, 3]);
  assert.deepEqual(split(9), [3, 3, 3]);
});

test("partitionRows: no single-image rows when a pairing exists", () => {
  for (let n = 2; n <= 20; n++) {
    const sizes = partitionRows(Array(n).fill(1.5), 4, 1200, 6, 240);
    assert.equal(sizes.reduce((a, b) => a + b, 0), n);
    assert.ok(sizes.every((s) => s >= 2), `n=${n} -> ${sizes}`);
  }
});

test("partitionRows: mixed aspects keep row heights near the target", () => {
  // Two panoramas and four portraits: panoramas should not share a row with all the portraits.
  const a = [3, 3, 0.67, 0.67, 0.67, 0.67];
  const sizes = partitionRows(a, 4, 1000, 6, 240);
  let at = 0;
  for (const s of sizes) {
    const h = fillHeight(a.slice(at, at + s), 1000, 6);
    assert.ok(h > 120 && h < 480, `row of ${s} has height ${h}`);
    at += s;
  }
});

test("fillHeight fills the width exactly", () => {
  const h = fillHeight([1.5, 0.75], 800, 6);
  near(1.5 * h + 0.75 * h + 6, 800);
});

test("EVERY row fills the container edge to edge, including the last and capped rows", () => {
  const sets = [
    [1.5, 1.5, 1.5, 0.67, 1, 1.78, 1.5],
    [0.67, 0.67],
    [3, 0.43, 3, 2, 1],
    [1.5, 1.5, 1.5, 1.5, 1.5],
    Array(11).fill(0.67),
  ];
  for (const aspects of sets)
    for (const width of [350, 600, 1000, 1600])
      for (const r of layoutRows(aspects, { ...base, width })) near(rowWidth(r, 6), width);
});

test("two landscapes make one row, taller than target", () => {
  const rows = layoutRows([1.5, 1.5], base);
  assert.equal(rows.length, 1);
  assert.ok(rows[0].height > 240);
  assert.equal(rows[0].cropped, false);
});

test("height cap: two portraits keep full width at the capped height and are cropped", () => {
  const rows = layoutRows([0.67, 0.67], { ...base, width: 1000 });
  assert.equal(rows.length, 1);
  near(rows[0].height, 1.6 * 240);
  assert.equal(rows[0].cropped, true);
  near(rowWidth(rows[0], 6), 1000);
});

test("5 images become 3+2 on a wide container", () => {
  const rows = layoutRows(Array(5).fill(1.5), { ...base, width: 1200 });
  assert.deepEqual(rows.map((r) => r.indices.length), [3, 2]);
});

test("indices cover every image exactly once, in order", () => {
  const rows = layoutRows(Array(9).fill(1.5), { ...base, width: 1200 });
  assert.deepEqual(rows.flatMap((r) => r.indices), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});

test("narrow container reduces images per row so rows do not collapse", () => {
  const rows = layoutRows(Array(4).fill(1.5), { ...base, width: 350 });
  assert.ok(Math.max(...rows.map((r) => r.indices.length)) < 4);
  for (const r of rows) assert.ok(r.height >= 0.55 * 240 - 1e-9 || r.indices.length === 1, `row height ${r.height}`);
});

test("narrow container: two portraits stay side by side, two landscapes stack", () => {
  assert.equal(layoutRows([0.67, 0.67], { ...base, width: 350 }).length, 1);
  assert.equal(layoutRows([1.5, 1.5], { ...base, width: 350 }).length, 2);
});

test("invalid aspects fall back to the default ratio", () => {
  const rows = layoutRows([NaN, 0, -1, 1.5], base);
  assert.equal(rows.flatMap((r) => r.indices).length, 4);
  for (const r of rows) assert.ok(Number.isFinite(r.height) && r.height > 0);
});

test("empty input and zero width", () => {
  assert.deepEqual(layoutRows([], base), []);
  assert.deepEqual(layoutRows([1, 1], { ...base, width: 0 }), []);
});

test("layoutGalleryRows: rows fill the width exactly at any row height", () => {
  const o = { width: 800, gap: 6, maxPerRow: 4, rowHeight: 240 };
  for (const r of layoutGalleryRows([1.5, 0.67, 1.5, 1.5, 0.67], o)) {
    assert.ok(Math.abs(r.widths.reduce((a, b) => a + b, 0) + o.gap * (r.widths.length - 1) - o.width) < 1e-6);
  }
});

test("layoutGalleryRows aims for the row height it is given and caps rows at 1.6 times it", () => {
  const aspects = [1.5, 0.67, 1.5, 1.5, 0.67, 1, 2.4, 0.75, 1.33];
  for (const rowHeight of [120, 240, 480]) {
    const o = { width: 900, gap: 8, maxPerRow: 4, rowHeight };
    const same = layoutRows(aspects, { width: 900, gap: 8, maxPerRow: 4, targetHeight: rowHeight });
    assert.deepEqual(layoutGalleryRows(aspects, o), same);
    for (const r of same) assert.ok(r.height <= 1.6 * rowHeight + 1e-9);
  }
  // Two portraits on a wide page are capped, not drawn as tall as the page is wide.
  const tall = layoutGalleryRows([0.67, 0.67], { width: 1200, gap: 8, maxPerRow: 4, rowHeight: 200 });
  assert.equal(tall[0].height, 320);
  // Lower rows fit more pictures in a row than taller ones.
  const low = layoutGalleryRows(aspects, { width: 900, gap: 8, maxPerRow: 8, rowHeight: 120 });
  const high = layoutGalleryRows(aspects, { width: 900, gap: 8, maxPerRow: 8, rowHeight: 480 });
  assert.ok(low.length < high.length);
});
