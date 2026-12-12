import test from "node:test";
import assert from "node:assert/strict";
import { MAX_ROW_CROP, partitionRows, fillHeight, layoutRows, layoutGalleryRows, type RowOptions } from "../src/core/rows.ts";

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

test("every row fills the container edge to edge, the last included; a capped row only as far as a slight crop allows", () => {
  const sets = [
    [1.5, 1.5, 1.5, 0.67, 1, 1.78, 1.5],
    [0.67, 0.67],
    [3, 0.43, 3, 2, 1],
    [1.5, 1.5, 1.5, 1.5, 1.5],
    Array(11).fill(0.67),
  ];
  for (const aspects of sets)
    for (const width of [350, 600, 1000, 1600])
      for (const r of layoutRows(aspects, { ...base, width })) {
        if (!r.cropped) { near(rowWidth(r, 6), width); continue; }
        // Capped: never wider than the container, and no picture loses more than MAX_ROW_CROP of its height.
        assert.ok(rowWidth(r, 6) <= width + 1e-6);
        r.indices.forEach((i, j) => assert.ok(1 - (aspects[i] * r.height) / r.widths[j] <= MAX_ROW_CROP + 1e-9));
        // Short of the width only when the full crop is used.
        if (rowWidth(r, 6) < width - 1e-6) r.indices.forEach((i, j) => near(r.widths[j], (aspects[i] * r.height) / (1 - MAX_ROW_CROP)));
      }
});

test("two landscapes make one row, taller than target", () => {
  const rows = layoutRows([1.5, 1.5], base);
  assert.equal(rows.length, 1);
  assert.ok(rows[0].height > 240);
  assert.equal(rows[0].cropped, false);
});

test("height cap: two portraits on a wide page stay at the cap, cropped only slightly, in a narrower row (PAT-193)", () => {
  const rows = layoutRows([0.67, 0.67], { ...base, width: 1000 });
  assert.equal(rows.length, 1);
  near(rows[0].height, 1.6 * 240);
  assert.equal(rows[0].cropped, true);
  // Each cell is the portrait's own width at 384px plus the 10% crop allowance, not half the page.
  for (const w of rows[0].widths) near(w, (0.67 * 384) / 0.9);
  near(rowWidth(rows[0], 6), (2 * 0.67 * 384) / 0.9 + 6);
});

test("height cap on a normal page: a row needing less than the crop bound still fills the width", () => {
  // A square and a portrait (639 x 1024) at 700px: filling it crops each picture by under 10%.
  const aspects = [1, 639 / 1024];
  const rows = layoutRows(aspects, { ...base, gap: 8, width: 700 });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].cropped, true);
  near(rowWidth(rows[0], 8), 700);
  const crop = 1 - (aspects[0] * rows[0].height) / rows[0].widths[0];
  assert.ok(crop > 0.09 && crop < MAX_ROW_CROP, `crop ${crop}`);
});

test("height cap on a wide page: the reported square and portrait are no longer zoomed in (PAT-193)", () => {
  // At 1100px the old layout drew the square 672 x 384 (43% of it cut off). Now it loses 10% at most.
  const aspects = [1, 639 / 1024];
  const [row] = layoutGalleryRows(aspects, { width: 1100, gap: 8, maxPerRow: 4, rowHeight: 240 });
  near(row.height, 384);
  near(row.widths[0], 384 / 0.9);
  near(row.widths[1], ((639 / 1024) * 384) / 0.9);
  assert.ok(rowWidth(row, 8) < 1100 * 0.7);
});

test("a single picture alone in a capped row is drawn at the cap, almost whole", () => {
  const [row] = layoutRows([1], { ...base, maxPerRow: 1, width: 1200 });
  near(row.height, 384);
  near(row.widths[0], 384 / 0.9);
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

test("fillHeight: no pictures, or pictures with no width, give a height of 0", () => {
  assert.equal(fillHeight([], 800, 6), 0);
  assert.equal(fillHeight([0, 0], 800, 6), 0);
});

test("partitionRows: one picture per row allowed (or none) puts every picture on its own row", () => {
  assert.deepEqual(partitionRows([1.5, 0.67, 1], 1, 1200, 6, 240), [1, 1, 1]);
  assert.deepEqual(partitionRows([1.5, 0.67], 0, 1200, 6, 240), [1, 1]);
  assert.deepEqual(layoutRows([1.5, 1.5, 1.5], { ...base, width: 1200, maxPerRow: 1 }).map((r) => r.indices), [[0], [1], [2]]);
});

test("partitionRows: no pictures make no rows", () => {
  assert.deepEqual(partitionRows([], 4, 800, 6, 240), []);
});

test("partitionRows: a row shorter than the minimum pays three times its shortfall", () => {
  // Two squares, 40px wide in all, target 100: one row of two is 20px high and costs 0.8² = 0.64;
  // a row each is 40px high and costs 2 × 0.6² = 0.72. A minimum of m adds 3 × (m - 20) / 100 to the
  // single row, so it splits once m passes 22.67. (A weight of 2 would split at 24, a weight of 4 at 22.)
  assert.deepEqual(partitionRows([1, 1], 2, 40, 0, 100), [2]);
  assert.deepEqual(partitionRows([1, 1], 2, 40, 0, 100, 22.5), [2]);
  assert.deepEqual(partitionRows([1, 1], 2, 40, 0, 100, 23.5), [1, 1]);
});

test("partitionRows: a split must cost more than 1e-9 less to beat the larger row; exactly 1e-9 less is a tie", () => {
  // At this minimum the split costs exactly 1e-9 less than one row of two (found by search).
  assert.deepEqual(partitionRows([1, 1], 2, 40, 0, 100, 22.666666699999993), [2]);
  assert.deepEqual(partitionRows([1, 1], 2, 40, 0, 100, 22.6666668), [1, 1]);
});

test("layoutRows: rows below 0.55 times the target count as short, which decides narrow pages", () => {
  // Three landscapes, target 240 (short below 132): one row of three is 123px at 570px wide and is
  // kept, but 116px at 540px wide, where two plus one wins. A minimum of 0.5 or 0.6 moves that point.
  const sizes = (width: number) => layoutRows([1.5, 1.5, 1.5], { width, gap: 8, targetHeight: 240, maxPerRow: 4 }).map((r) => r.indices.length);
  assert.deepEqual(sizes(570), [3]);
  assert.deepEqual(sizes(540), [2, 1]);
});

test("layoutRows: a row exactly at the height cap is not cropped; one pixel over is", () => {
  // Two squares with no gap fill 320px at 160px high: exactly 1.6 times the target of 100.
  const at = layoutRows([1, 1], { width: 320, gap: 0, targetHeight: 100, maxPerRow: 4 });
  assert.equal(at[0].height, 160);
  assert.equal(at[0].cropped, false);
  const over = layoutRows([1, 1], { width: 322, gap: 0, targetHeight: 100, maxPerRow: 4 });
  assert.equal(over[0].height, 160);
  assert.equal(over[0].cropped, true);
});

test("layoutRows: missing, zero, negative or infinite shapes are laid out as 3:2", () => {
  const bad = layoutRows([NaN, 0, -1, Infinity, 1.5], { ...base, width: 1200 });
  assert.deepEqual(bad, layoutRows(Array(5).fill(1.5), { ...base, width: 1200 }));
});
