import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseTemplateList, templateBands, type Template } from "../src/core/templates.ts";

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
