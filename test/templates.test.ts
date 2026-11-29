import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parseTemplateList, validateTemplate, mergeTemplates, cellAspects, cropLoss,
  pickBest, nearestCount, resolveTemplate, parseAspect, type Template,
} from "../src/core/templates.ts";

const json = JSON.parse(readFileSync(new URL("../src/templates/default.json", import.meta.url), "utf8"));
const { templates: defaults, errors } = parseTemplateList(json);
const get = (id: string) => defaults.find((t) => t.id === id)!;
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("default templates are all valid", () => {
  assert.deepEqual(errors, []);
  assert.equal(defaults.length, 39);
});

test("default set has 3 to 6 templates for every count from 2 to 9", () => {
  for (let n = 2; n <= 9; n++) {
    const k = defaults.filter((t) => t.count === n).length;
    assert.ok(k >= 3 && k <= 6, `count ${n} has ${k}`);
  }
});

test("validateTemplate: rejects broken templates with a reason", () => {
  const ok = { id: "x1", count: 2, name: "X", aspect: "3/2", columns: "1fr 1fr", rows: "1fr", areas: ["a b"] };
  assert.equal(validateTemplate(ok).ok, true);
  const cases: [string, unknown][] = [
    ["id", { ...ok, id: "Bad Id" }],
    ["count", { ...ok, count: 1 }],
    ["aspect", { ...ok, aspect: "wide" }],
    ["columns", { ...ok, columns: "100px 1fr" }],
    ["row count", { ...ok, rows: "1fr 1fr" }],
    ["entry per column", { ...ok, areas: ["a"] }],
    ["letters", { ...ok, areas: ["a c"] }],
    ["rectangle", { ...ok, count: 3, columns: "1fr 1fr 1fr", rows: "1fr", areas: ["a b a"] }],
    ["not an object", null],
  ];
  for (const [what, bad] of cases) {
    const v = validateTemplate(bad);
    assert.equal(v.ok, false, what);
  }
});

test("parseTemplateList drops invalid and duplicate entries, never throws", () => {
  const ok = { id: "x1", count: 2, name: "X", aspect: "3/2", columns: "1fr 1fr", rows: "1fr", areas: ["a b"] };
  const r = parseTemplateList([ok, ok, { nope: true }, 5]);
  assert.equal(r.templates.length, 1);
  assert.equal(r.errors.length, 3);
  assert.equal(parseTemplateList("nope").templates.length, 0);
});

test("mergeTemplates: user id replaces default; new ids append", () => {
  const user: Template[] = [{ ...get("2a"), name: "Mine" }, { ...get("2b"), id: "my-new", name: "New" }];
  const merged = mergeTemplates(defaults, user);
  assert.equal(merged.find((t) => t.id === "2a")!.name, "Mine");
  assert.equal(merged[merged.length - 1].id, "my-new");
  assert.equal(merged.length, defaults.length + 1);
});

test("parseAspect", () => {
  near(parseAspect("3/2")!, 1.5);
  assert.equal(parseAspect("0/2"), null);
  assert.equal(parseAspect("x"), null);
});

test("5 or more images: every count has at least two templates with 2+ large cells", () => {
  // A "large" cell is one whose area is at least about twice the smallest cell's area.
  const area = (t: Template) => {
    const cols = t.columns.split(" ").map(parseFloat), rows = t.rows.split(" ").map(parseFloat);
    const cs = cols.reduce((a, b) => a + b, 0), rs = rows.reduce((a, b) => a + b, 0);
    const grid = t.areas.map((r) => r.split(" "));
    return "abcdefghi".slice(0, t.count).split("").map((l) => {
      let a = 0;
      grid.forEach((row, r) => row.forEach((ch, c) => { if (ch === l) a += (cols[c] / cs) * (rows[r] / rs); }));
      return a;
    });
  };
  for (let n = 5; n <= 9; n++) {
    const multi = defaults.filter((t) => t.count === n && (() => {
      const a = area(t), min = Math.min(...a);
      return a.filter((x) => x >= 1.9 * min).length >= 2;
    })());
    assert.ok(multi.length >= 2, `count ${n}: only ${multi.map((t) => t.id)}`);
  }
});

test("cellAspects: 2a side by side is two cells of 0.75", () => {
  const c = cellAspects(get("2a"));
  near(c[0], 0.75); near(c[1], 0.75);
});

test("cellAspects: 3b large cell spans both rows", () => {
  // 3/2 total, columns 2fr 1fr, rows 1fr 1fr. Cell a: w=2/3*1.5, h=1 -> 1.0. Cells b, c: w=1/3*1.5, h=0.5 -> 1.0
  const c = cellAspects(get("3b"));
  near(c[0], 1); near(c[1], 1); near(c[2], 1);
});

test("cellAspects: every default cell has a positive finite aspect", () => {
  for (const t of defaults) {
    const c = cellAspects(t);
    assert.equal(c.length, t.count);
    for (const a of c) assert.ok(Number.isFinite(a) && a > 0, t.id);
  }
});

test("cropLoss", () => {
  near(cropLoss(1.5, 1.5), 0);
  near(cropLoss(2, 1), 0.5);
  near(cropLoss(1, 2), 0.5); // symmetric
  near(cropLoss(NaN, 1), 0);
});

test("pickBest: portraits prefer tall cells; landscapes prefer wide cells", () => {
  const portraits = [0.67, 0.67];
  const landscapes = [1.5, 1.5];
  const twos = defaults.filter((t) => t.count === 2);
  assert.equal(pickBest(portraits, twos)!.id, "2a"); // 0.75 cells are the closest to 0.67
  assert.equal(pickBest(landscapes, twos)!.id, "2b"); // stacked cells are 1.5 each
});

test("pickBest: ties keep the earlier template in list order", () => {
  const a = get("2a");
  const twin = { ...a, id: "2a-twin" };
  assert.equal(pickBest([1, 1], [a, twin])!.id, "2a");
});

test("nearestCount prefers the smaller on ties", () => {
  assert.equal(nearestCount(5, [4, 6]), 4);
  assert.equal(nearestCount(12, [2, 3, 9]), 9);
  assert.equal(nearestCount(1, [2, 3]), 2);
  assert.equal(nearestCount(3, []), null);
});

test("resolveTemplate: auto picks a template with the right count", () => {
  const r = resolveTemplate(null, [1.5, 0.67, 1], defaults);
  assert.equal(r.template!.count, 3);
  assert.equal(r.mismatch, false);
  assert.deepEqual(r.overflow, []);
});

test("resolveTemplate: explicit id with matching count is used", () => {
  const r = resolveTemplate("3b", [1.5, 0.67, 1], defaults);
  assert.equal(r.template!.id, "3b");
});

test("resolveTemplate: count mismatch uses nearest fit, flags it, never drops images", () => {
  const fewer = resolveTemplate("4a", [1.5, 0.67, 1], defaults);
  assert.equal(fewer.template!.count, 3);
  assert.equal(fewer.mismatch, true);
  const more = resolveTemplate("3b", [1, 1, 1, 1, 1], defaults);
  assert.equal(more.template!.count, 5);
  assert.equal(more.mismatch, true);
});

test("resolveTemplate: more than 9 images -> 9-cell template plus overflow", () => {
  const r = resolveTemplate(null, Array(11).fill(1.5), defaults);
  assert.equal(r.template!.count, 9);
  assert.deepEqual(r.overflow, [9, 10]);
});

test("resolveTemplate: unknown id falls back to auto without a mismatch", () => {
  const r = resolveTemplate("nope", [1.5, 0.67, 1], defaults);
  assert.equal(r.unknownId, true);
  assert.equal(r.mismatch, false);
  assert.equal(r.template!.count, 3);
});

test("resolveTemplate: fewer than 2 images -> no template", () => {
  assert.equal(resolveTemplate(null, [1.5], defaults).template, null);
  assert.equal(resolveTemplate(null, [], defaults).template, null);
});
