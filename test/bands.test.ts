import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bandCells, parseTemplateList, templateBands, type Template } from "../src/core/templates.ts";
import { inNoteOrder } from "../src/core/zoom.ts";

const json = JSON.parse(readFileSync(new URL("../src/templates/default.json", import.meta.url), "utf8"));
const { templates: defaults } = parseTemplateList(json);
const get = (id: string) => defaults.find((t) => t.id === id)!;
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("a single-row layout is one band", () => {
  const bands = templateBands(get("2a"));
  assert.equal(bands.length, 1);
  assert.deepEqual(bands[0], { rows: "1fr", areas: ["a b"], tracks: 1, share: 1 });
});

test("stacked rows that no picture spans become one band each", () => {
  const bands = templateBands(get("2b"));
  assert.deepEqual(bands.map((b) => b.areas), [["a"], ["b"]]);
  assert.deepEqual(bands.map((b) => b.share), [0.5, 0.5]);
});

test("three, two, three breaks after every row", () => {
  const t = get("8c");
  const bands = templateBands(t);
  assert.equal(bands.length, 3);
  assert.deepEqual(bands.map((b) => b.areas.length), [1, 1, 1]);
});

test("a picture spanning rows keeps those rows in one band", () => {
  const bands = templateBands(get("6c"));
  assert.equal(bands.length, 2);
  assert.deepEqual(bands[0], { rows: "1fr 1fr", areas: ["a a b", "a a c"], tracks: 2, share: 2 / 3 });
  assert.deepEqual(bands[1].areas, ["d e f"]);
  near(bands[1].share, 1 / 3);
});

test("a layout whose columns never line up across rows stays whole", () => {
  // 5f: the left column breaks at half height, the right one at thirds.
  for (const id of ["3b", "3c", "4b", "4d", "5c", "5f"]) assert.equal(templateBands(get(id)).length, 1, id);
});

test("uneven row heights give each band its share of the height", () => {
  const t: Template = { id: "x", count: 3, name: "x", aspect: "1/1", columns: "1fr 1fr", rows: "3fr 1fr", areas: ["a b", "c c"] };
  const bands = templateBands(t);
  assert.deepEqual(bands.map((b) => b.rows), ["3fr", "1fr"]);
  assert.deepEqual(bands.map((b) => b.share), [0.75, 0.25]);
});

test("every built-in layout splits into bands that rebuild it exactly", () => {
  for (const t of defaults) {
    const bands = templateBands(t);
    assert.deepEqual(bands.flatMap((b) => b.areas), t.areas, t.id);
    assert.deepEqual(bands.flatMap((b) => b.rows.split(" ")), t.rows.trim().split(/\s+/), t.id);
    near(bands.reduce((s, b) => s + b.share, 0), 1);
    // No picture appears in two bands.
    const owner = new Map<string, number>();
    bands.forEach((b, i) => b.areas.join(" ").split(/\s+/).forEach((l) => {
      assert.ok(!owner.has(l) || owner.get(l) === i, `${t.id}: ${l} crosses a band edge`);
      owner.set(l, i);
    }));
  }
});

test("each band names the pictures it draws, and every picture is drawn exactly once", () => {
  assert.deepEqual(bandCells(get("3e")), [[1, 2], [0]]);
  assert.deepEqual(bandCells(get("6c")), [[0, 1, 2], [3, 4, 5]]);
  for (const t of defaults) {
    const drawn = bandCells(t).flat();
    assert.deepEqual([...drawn].sort((a, b) => a - b), Array.from({ length: t.count }, (_, i) => i), t.id);
  }
});

test("the lightbox steps through every built-in layout's pictures in note order", () => {
  // The page holds a collage's cells band by band, then any pictures past its count as a gallery.
  // Each carries its place in the note; the lightbox sorts by it.
  let outOfOrder = 0;
  for (const t of defaults) {
    const total = t.count + 2;
    const page = [...bandCells(t).flat(), t.count, t.count + 1];
    if (page.some((p, i) => p !== i)) outOfOrder++;
    assert.deepEqual(inNoteOrder(page, (p) => p), Array.from({ length: total }, (_, i) => i), t.id);
  }
  assert.ok(outOfOrder > 0, "at least one built-in layout is drawn out of note order");
});

test("pictures without a place keep their page order, after those with one", () => {
  const items = [{ n: "x" }, { n: "b", at: 1 }, { n: "y" }, { n: "a", at: 0 }];
  assert.deepEqual(inNoteOrder(items, (i) => i.at).map((i) => i.n), ["a", "b", "x", "y"]);
  assert.deepEqual(inNoteOrder([], () => 0), []);
});
