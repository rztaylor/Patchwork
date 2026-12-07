import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parseTemplateList, validateTemplate, cellAspects, cropLoss,
  pickBest, nearestCount, resolveTemplate, collageAspect, parseAspect, bestAspect, layoutFit, pickBestAdaptive, totalCropLoss, type Template,
  cellArea, collageGeometry, gridAreas, UNKNOWN_ASPECT,
} from "../src/core/templates.ts";

const json = JSON.parse(readFileSync(new URL("../src/templates/default.json", import.meta.url), "utf8"));
const { templates: defaults, errors } = parseTemplateList(json);
const get = (id: string) => defaults.find((t) => t.id === id)!;
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("default templates are all valid", () => {
  assert.deepEqual(errors, []);
  assert.equal(defaults.length, 49);
});

test("default set has 5 to 7 templates for every count from 2 to 9", () => {
  for (let n = 2; n <= 9; n++) {
    const k = defaults.filter((t) => t.count === n).length;
    assert.ok(k >= 5 && k <= 7, `count ${n} has ${k}`);
  }
});

test("released layout names are all still there: a name is never renamed or removed", () => {
  // Notes store these names. Add new layouts with the next free letter; never edit this list.
  const released = [
    "2a", "2b", "2c", "2d", "2e",
    "3a", "3b", "3c", "3d", "3e", "3f", "3g",
    "4a", "4b", "4c", "4d", "4e", "4f",
    "5a", "5b", "5c", "5d", "5e", "5f", "5g",
    "6a", "6b", "6c", "6d", "6e",
    "7a", "7b", "7c", "7d", "7e", "7f", "7g",
    "8a", "8b", "8c", "8d", "8e", "8f",
    "9a", "9b", "9c", "9d", "9e", "9f",
  ];
  const ids = new Set(defaults.map((t) => t.id));
  for (const id of released) assert.ok(ids.has(id), `${id} is missing`);
  for (const t of defaults) assert.equal(t.id, `${t.count}${t.id.slice(1)}`, `${t.id}: name starts with its count`);
});

test("evened layouts: every cell has the same shape, so matching pictures are not cropped", () => {
  for (const id of ["5a", "5b", "7a", "7c", "8c", "8e", "9c", "9e"]) {
    const c = cellAspects(get(id));
    for (const a of c) near(a, c[0], 1e-9);
    assert.ok(pickBestAdaptive(Array(get(id).count).fill(c[0]), [get(id)])!.loss < 1e-9, id);
  }
});

test("Auto: a panorama followed by 2 to 4 landscapes keeps the panorama uncropped", () => {
  for (const n of [2, 3, 4]) {
    const imgs = [3, ...Array(n).fill(1.5)];
    const r = resolveTemplate(null, imgs, defaults);
    const c = cellAspects(r.template!, r.aspect!);
    near(cropLoss(imgs[0], c[0]), 0, 1e-3);
    assert.ok(r.template!.count === n + 1, `${n}: ${r.template!.id}`);
  }
});

test("band layouts fit 7 to 9 matching landscapes with no crop", () => {
  for (const id of ["7f", "8f", "9f", "7g"]) {
    const t = get(id);
    const imgs = Array(t.count).fill(1.5);
    if (id === "7g") imgs[3] = 3; // three, panorama, three
    assert.ok(bestAspect(imgs, t).loss < 1e-3, id);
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

test("cellAspects with an overall shape override scales the widths", () => {
  const t = get("3d"); // large top, two small below; designed at 4/3
  const own = cellAspects(t);
  const square = cellAspects(t, 1);
  for (let i = 0; i < own.length; i++) near(square[i], own[i] * (1 / (4 / 3)));
  near(square[0], 1.5); // top cell of the 1:1 version is 3:2
});

test("bestAspect: three 3:2 pictures fit 'one large, two small' exactly at 1:1", () => {
  const r = bestAspect([1.5, 1.5, 1.5], get("3d"));
  assert.ok(r.loss < 1e-3, `loss ${r.loss}`);
  assert.ok(Math.abs(r.aspect - 1) < 0.03, `aspect ${r.aspect}`);
});

test("bestAspect never does worse than the template's own shape and stays in range", () => {
  for (const t of defaults) {
    const imgs = [1.5, 0.67, 1, 4, 1.78, 0.8, 1.2, 2.2, 0.5].slice(0, t.count);
    const r = bestAspect(imgs, t);
    assert.ok(r.loss <= totalCropLoss(imgs, t) + 1e-9, t.id);
    assert.ok(r.aspect >= 0.6 - 1e-9 && r.aspect <= 2.4 + 1e-9 || r.aspect === parseAspect(t.aspect), t.id);
  }
});

test("pickBestAdaptive finds a zero-loss layout for matching pictures", () => {
  const r = pickBestAdaptive([1.5, 1.5, 1.5], defaults.filter((t) => t.count === 3))!;
  assert.ok(r.loss < 1e-3, `loss ${r.loss} with ${r.template.id}`);
});

test("resolveTemplate: Auto returns the chosen shape; an explicit matching template keeps its own", () => {
  const auto = resolveTemplate(null, [1.5, 1.5, 1.5], defaults);
  assert.ok(auto.aspect !== null && Math.abs(auto.aspect - 1) < 0.05, `aspect ${auto.aspect}`);
  assert.equal(resolveTemplate("3b", [1.5, 1.5, 1.5], defaults).aspect, null);
});

test("resolveTemplate: an explicit template keeps its designed shape; collageAspect scales its height", () => {
  const imgs = [1.5, 1.5, 1.5];
  const r = resolveTemplate("3d", imgs, defaults);
  assert.equal(r.template!.id, "3d");
  assert.equal(r.aspect, null);
  const base = collageAspect(r, 1)!;
  assert.ok(Math.abs(base - parseAspect(r.template!.aspect)!) < 1e-9);
  assert.ok(Math.abs(collageAspect(r, 1.25)! - base / 1.25) < 1e-9); // taller: smaller width/height
  assert.ok(collageAspect(r, 0.8)! > base);
  // Auto's chosen shape is scaled the same way.
  const auto = resolveTemplate(null, imgs, defaults);
  assert.ok(Math.abs(collageAspect(auto, 2)! - auto.aspect! / 2) < 1e-9);
  assert.equal(collageAspect(resolveTemplate(null, [1.5], defaults), 1), null);
});

test("layoutFit: fitted when the kept shape is the best one, best when the designed shape already is", () => {
  assert.equal(layoutFit(1.235, 4 / 3, 1.23456), "fitted"); // written to three decimals
  assert.equal(layoutFit(undefined, 1, 1), "best");
  assert.equal(layoutFit(undefined, 4 / 3, 1), "unfitted");
  assert.equal(layoutFit(2, 4 / 3, 1), "unfitted"); // kept from Auto, or the pictures changed since
  assert.equal(layoutFit(1.5, 1, 1), "unfitted"); // a kept shape counts even if the designed one is best
});

test("collageGeometry: an explicit template at its designed shape, with cells to match", () => {
  const g = collageGeometry("3b", [1.5, 1.5, 1.5], defaults, {}, 1);
  assert.equal(g.template?.id, "3b");
  near(g.baseAspect!, parseAspect(get("3b").aspect)!);
  near(g.shape!, g.baseAspect!);
  assert.deepEqual(g.cells, cellAspects(get("3b"), g.shape!));
});

test("collageGeometry: the height override wins over the default, and the default applies without one", () => {
  const base = parseAspect(get("2a").aspect)!;
  near(collageGeometry("2a", [1, 1], defaults, {}, 1.25).shape!, base / 1.25);
  near(collageGeometry("2a", [1, 1], defaults, { height: 0.8 }, 1.25).shape!, base / 0.8);
  // The base shape ignores height; cells follow the drawn shape.
  const g = collageGeometry("2a", [1, 1], defaults, { height: 0.8 }, 1);
  near(g.baseAspect!, base);
  assert.deepEqual(g.cells, cellAspects(get("2a"), base / 0.8));
});

test("collageGeometry: a kept shape (pw:aspect) is used for an explicit template", () => {
  const g = collageGeometry("3b", [1.5, 1.5, 1.5], defaults, { aspect: 1.2, height: 1.5 }, 1);
  near(g.baseAspect!, 1.2);
  near(g.shape!, 0.8);
});

test("collageGeometry: unknown picture shapes are laid out as UNKNOWN_ASPECT, the same as known 3:2 ones", () => {
  const unknown = collageGeometry(null, [NaN, undefined, 0], defaults, {}, 1);
  const known = collageGeometry(null, [UNKNOWN_ASPECT, UNKNOWN_ASPECT, UNKNOWN_ASPECT], defaults, {}, 1);
  assert.deepEqual(unknown.imageAspects, [UNKNOWN_ASPECT, UNKNOWN_ASPECT, UNKNOWN_ASPECT]);
  assert.equal(unknown.template?.id, known.template?.id);
  near(unknown.shape!, known.shape!);
});

test("collageGeometry: fewer than two pictures has no template, shape or cells", () => {
  const g = collageGeometry(null, [1.5], defaults, {}, 1);
  assert.equal(g.template, null);
  assert.equal(g.baseAspect, null);
  assert.equal(g.shape, null);
  assert.deepEqual(g.cells, []);
});

test("cellArea and gridAreas: the names and CSS value a template's grid is drawn with", () => {
  assert.equal(cellArea(0), "a");
  assert.equal(cellArea(8), "i");
  assert.equal(gridAreas(get("3b").areas), get("3b").areas.map((a) => `'${a}'`).join(" "));
  assert.equal(gridAreas(["a b", "a c"]), "'a b' 'a c'");
});
