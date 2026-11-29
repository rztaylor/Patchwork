import test from "node:test";
import assert from "node:assert/strict";
import { splitCounts, fillHeight, layoutRows, type RowOptions } from "../src/core/rows.ts";

const base: RowOptions = { width: 800, gap: 6, targetHeight: 240, maxPerRow: 4, finalRow: "stretch" };
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("splitCounts balances rows", () => {
  assert.deepEqual(splitCounts(2, 4), [2]);
  assert.deepEqual(splitCounts(4, 4), [4]);
  assert.deepEqual(splitCounts(5, 4), [3, 2]);
  assert.deepEqual(splitCounts(7, 4), [4, 3]);
  assert.deepEqual(splitCounts(9, 4), [3, 3, 3]);
  assert.deepEqual(splitCounts(10, 4), [4, 3, 3]);
  assert.deepEqual(splitCounts(0, 4), []);
});

test("splitCounts never leaves a single orphan when max >= 3", () => {
  for (let max = 3; max <= 6; max++)
    for (let n = 2; n <= 40; n++) {
      const c = splitCounts(n, max);
      assert.equal(c.reduce((a, b) => a + b, 0), n);
      assert.ok(Math.max(...c) <= max);
      if (c.length > 1) assert.ok(c[c.length - 1] >= 2, `n=${n} max=${max} -> ${c}`);
    }
});

test("fillHeight fills the width exactly", () => {
  const h = fillHeight([1.5, 0.75], 800, 6);
  near(1.5 * h + 0.75 * h + 6, 800);
});

test("stretched rows fill the container width", () => {
  const rows = layoutRows([1.5, 1.5, 1.5, 0.67, 1, 1.78, 1.5], { ...base, width: 1000 });
  for (const r of rows) {
    if (r.align !== "stretch") continue;
    const total = r.widths.reduce((a, b) => a + b, 0) + 6 * (r.widths.length - 1);
    near(total, 1000);
  }
});

test("two landscapes make one row, taller than target", () => {
  const rows = layoutRows([1.5, 1.5], base);
  assert.equal(rows.length, 1);
  assert.ok(rows[0].height > 240);
  assert.equal(rows[0].align, "stretch");
});

test("height cap: two portraits do not become enormous; row is centred", () => {
  const rows = layoutRows([0.67, 0.67], { ...base, width: 1000 });
  assert.equal(rows.length, 1);
  near(rows[0].height, 1.6 * 240);
  assert.equal(rows[0].align, "center");
  const total = rows[0].widths.reduce((a, b) => a + b, 0) + 6;
  assert.ok(total < 1000);
});

test("5 images become 3+2 on a wide container", () => {
  const rows = layoutRows([1.5, 1.5, 1.5, 1.5, 1.5], { ...base, width: 1200 });
  assert.deepEqual(rows.map((r) => r.indices.length), [3, 2]);
});

test("indices cover every image exactly once, in order", () => {
  const rows = layoutRows(Array(9).fill(1.5), { ...base, width: 1200 });
  assert.deepEqual(rows.flatMap((r) => r.indices), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});

test("final row 'start' keeps target height and left alignment", () => {
  const rows = layoutRows([1.5, 1.5, 1.5, 1.5, 1.5], { ...base, width: 2000, maxPerRow: 3, finalRow: "start" });
  assert.deepEqual(rows.map((r) => r.indices.length), [3, 2]);
  const last = rows[1];
  assert.ok(last.height <= 240 + 1e-9);
  assert.equal(last.align, last.height === fillHeight([1.5, 1.5], 2000, 6) ? "stretch" : "start");
});

test("narrow container reduces images per row so rows do not collapse", () => {
  const rows = layoutRows([1.5, 1.5, 1.5, 1.5], { ...base, width: 350 });
  assert.ok(Math.max(...rows.map((r) => r.indices.length)) < 4);
  for (const r of rows) assert.ok(r.height >= 0.55 * 240 - 1e-9, `row height ${r.height}`);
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
