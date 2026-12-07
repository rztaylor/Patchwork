import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parseTemplateList, validateTemplate, cellAspects, cropLoss,
  pickBest, nearestCount, resolveTemplate, collageAspect, parseAspect, bestAspect, layoutFit, pickBestAdaptive, totalCropLoss, type Template,
  cellArea, collageGeometry, gridAreas, UNKNOWN_ASPECT, templateBands, bandCells, AUTO_ASPECT_MAX,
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

const OK_TEMPLATE = { id: "x1", count: 2, name: "X", aspect: "3/2", columns: "1fr 1fr", rows: "1fr", areas: ["a b"] };
const reasonOf = (x: unknown) => {
  const v = validateTemplate(x);
  assert.equal(v.ok, false, `accepted ${JSON.stringify(x)}`);
  return v.ok ? "" : v.reason;
};

test("validateTemplate: a well-formed template is accepted as its own copy", () => {
  const v = validateTemplate(OK_TEMPLATE);
  assert.ok(v.ok);
  assert.deepEqual(v.template, OK_TEMPLATE);
  assert.notEqual(v.template.areas, OK_TEMPLATE.areas);
});

test("validateTemplate: accepts counts 2 to 9, decimal fr tracks, padded tracks and ids with - and _", () => {
  const nine = { ...OK_TEMPLATE, count: 9, columns: Array(9).fill("1fr").join(" "), areas: ["a b c d e f g h i"] };
  assert.equal(validateTemplate(nine).ok, true);
  assert.equal(validateTemplate({ ...OK_TEMPLATE, columns: "1.5fr 1fr", rows: " 1fr " }).ok, true);
  assert.equal(validateTemplate({ ...OK_TEMPLATE, id: "a-b_9" }).ok, true);
});

test("validateTemplate: a picture may span several rows and columns when its area is a rectangle", () => {
  const t = { ...OK_TEMPLATE, count: 3, columns: "1fr 1fr 1fr", rows: "1fr 1fr", areas: ["a a b", "a a c"] };
  assert.equal(validateTemplate(t).ok, true);
});

test("validateTemplate: each rule rejects with its own reason", () => {
  const cases: [string, unknown, string][] = [
    ["null", null, "not an object"],
    ["a string", "2a", "not an object"],
    ["upper case id", { ...OK_TEMPLATE, id: "Bad Id" }, "id must be lowercase letters, digits, - or _"],
    ["id starting with -", { ...OK_TEMPLATE, id: "-x" }, "id must be lowercase letters, digits, - or _"],
    ["id not a string", { ...OK_TEMPLATE, id: 7 }, "id must be lowercase letters, digits, - or _"],
    ["count 1", { ...OK_TEMPLATE, count: 1 }, "count must be an integer from 2 to 9"],
    ["count 10", { ...OK_TEMPLATE, count: 10 }, "count must be an integer from 2 to 9"],
    ["count 2.5", { ...OK_TEMPLATE, count: 2.5 }, "count must be an integer from 2 to 9"],
    ["count a string", { ...OK_TEMPLATE, count: "2" }, "count must be an integer from 2 to 9"],
    ["empty name", { ...OK_TEMPLATE, name: "" }, "name is required"],
    ["no name", { ...OK_TEMPLATE, name: undefined }, "name is required"],
    ["aspect a word", { ...OK_TEMPLATE, aspect: "wide" }, "aspect must look like 3/2"],
    ["aspect a number", { ...OK_TEMPLATE, aspect: 1.5 }, "aspect must look like 3/2"],
    ["columns not a string", { ...OK_TEMPLATE, columns: 2 }, "columns and rows must be strings"],
    ["rows not a string", { ...OK_TEMPLATE, rows: ["1fr"] }, "columns and rows must be strings"],
    ["pixel column", { ...OK_TEMPLATE, columns: "100px 1fr" }, "columns must be fr tracks such as '2fr 1fr'"],
    ["pixel row", { ...OK_TEMPLATE, rows: "100px" }, "rows must be fr tracks such as '1fr 1fr'"],
    ["areas a string", { ...OK_TEMPLATE, areas: "a b" }, "areas must be an array of strings"],
    ["areas holding a number", { ...OK_TEMPLATE, areas: [1] }, "areas must be an array of strings"],
    ["more rows than areas", { ...OK_TEMPLATE, rows: "1fr 1fr" }, "areas row count must match rows"],
    ["areas row too short", { ...OK_TEMPLATE, areas: ["a"] }, "every areas row must have one entry per column"],
    ["a letter past i", { ...OK_TEMPLATE, areas: ["a z"] }, "areas may only use letters a to i"],
    ["a name longer than a letter", { ...OK_TEMPLATE, areas: ["ab b"] }, "areas may only use letters a to i"],
    ["a skipped letter", { ...OK_TEMPLATE, areas: ["a c"] }, "areas must use exactly the letters ab"],
    ["too few letters", { ...OK_TEMPLATE, count: 3, areas: ["a b"] }, "areas must use exactly the letters abc"],
    ["too many letters", { ...OK_TEMPLATE, columns: "1fr 1fr 1fr", areas: ["a b c"] }, "areas must use exactly the letters ab"],
    ["split along a row", { ...OK_TEMPLATE, columns: "1fr 1fr 1fr", areas: ["a b a"] }, "area a is not a rectangle"],
    ["split down a column", { ...OK_TEMPLATE, columns: "1fr", rows: "1fr 1fr 1fr", areas: ["b", "a", "b"] }, "area b is not a rectangle"],
    ["an L shape", { ...OK_TEMPLATE, rows: "1fr 1fr", areas: ["a a", "a b"] }, "area a is not a rectangle"],
  ];
  for (const [what, bad, reason] of cases) assert.equal(reasonOf(bad), reason, what);
});

test("parseTemplateList: drops invalid and duplicate entries, naming each by its place in the list from 1", () => {
  const r = parseTemplateList([OK_TEMPLATE, OK_TEMPLATE, { nope: true }, 5]);
  assert.deepEqual(r.templates, [OK_TEMPLATE]);
  assert.deepEqual(r.errors, [
    "template #2: duplicate id x1",
    "template #3: id must be lowercase letters, digits, - or _",
    "template #4: not an object",
  ]);
  assert.deepEqual(parseTemplateList("nope"), { templates: [], errors: ["template list is not an array"] });
});

test("parseAspect: width over height, spaces allowed; a zero or missing side is no shape", () => {
  near(parseAspect("3/2")!, 1.5);
  near(parseAspect(" 3 / 2 ")!, 1.5);
  assert.equal(parseAspect("0/2"), null);
  assert.equal(parseAspect("3/0"), null);
  assert.equal(parseAspect("x"), null);
});

test("a template written with extra spaces lays out the same as a tidy one", () => {
  const tidy = { ...OK_TEMPLATE, count: 3, rows: "1fr 2fr", areas: ["a b", "a c"] };
  const padded = { ...tidy, rows: " 1fr  2fr ", areas: [" a  b ", "a c "] };
  const v = validateTemplate(padded);
  assert.ok(v.ok);
  assert.deepEqual(cellAspects(v.template), cellAspects(tidy));
  assert.deepEqual(templateBands(v.template).map((b) => [b.rows, b.tracks, b.share]), [["1fr 2fr", 2, 1]]);
  assert.deepEqual(bandCells(v.template), [[0, 1, 2]]);
});

test("bandCells: a padded nine-picture template holds exactly its nine pictures", () => {
  const nine = { ...OK_TEMPLATE, count: 9, columns: "1fr 1fr 1fr", rows: "1fr 1fr 1fr", areas: [" a b c ", " d e f ", " g h i "] };
  assert.ok(validateTemplate(nine).ok);
  assert.deepEqual(bandCells(nine), [[0, 1, 2], [3, 4, 5], [6, 7, 8]]);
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
  assert.equal(cropLoss(0, 1), 0); // a picture or cell with no shape is not counted as cropped
  assert.equal(cropLoss(1, 0), 0);
});

// Two side-by-side cells, so each cell is half the overall shape. Used to build exact ties.
const pair = (id: string, aspect: string): Template => ({ id, count: 2, name: id, aspect, columns: "1fr 1fr", rows: "1fr", areas: ["a b"] });

test("pickBest: a template must crop less by more than 1e-9 to win; exactly 1e-9 less is still a tie", () => {
  const first = pair("first", "0.8/1");
  const tie = pair("tie", "0.8000000010000001/1");
  assert.equal(totalCropLoss([1, 1], tie), totalCropLoss([1, 1], first) - 1e-9);
  assert.equal(pickBest([1, 1], [first, tie])!.id, "first");
  assert.equal(pickBest([1, 1], [first, pair("better", "0.80001/1")])!.id, "better");
});

// Two pictures and a coarse search step (1.2) chosen so that 1.2 scores exactly 1e-9 better than the
// designed shape 1.2000000006063867; found by search, since such exact ties are rare in floating point.
const TIE_PICTURES = [0.6000000000000807, 0.6000000000000807];

test("bestAspect: another shape must score more than 1e-9 better to replace the designed one", () => {
  const designed = pair("t", "1.2000000006063867/1");
  assert.equal(bestAspect(TIE_PICTURES, designed).aspect, 1.2000000006063867);
  assert.equal(bestAspect(TIE_PICTURES, pair("t", "1.2000000012/1")).aspect, 1.2); // a clear gain does
});

test("pickBestAdaptive: a later template must score more than 1e-9 better to win; ties keep list order", () => {
  const first = pair("first", "1.2000000006063867/1");
  const tie = pair("tie", "6/5");
  assert.equal(bestAspect(TIE_PICTURES, tie).aspect, 1.2);
  assert.equal(pickBestAdaptive(TIE_PICTURES, [first, tie])!.template.id, "first");
});

test("bestAspect: the coarse search includes the widest allowed shape, so pictures that fit just inside it are not cropped", () => {
  const fit = AUTO_ASPECT_MAX * (1 - 0.0012); // one fine step below the widest shape
  const r = bestAspect([fit / 2, fit / 2], pair("t", "1/1"));
  assert.equal(r.aspect, fit);
  assert.equal(r.loss, 0);
});

test("bestAspect: the fine search reaches 4.8% above the best coarse shape", () => {
  // The designed shape fits the first picture, 4.8% wider fits the second; the two sit either side
  // of the most comfortable shape, the wider one a little closer, and every coarse step does worse.
  const own = (1.35 / Math.sqrt(1.048)) * (1 - 1e-4);
  const wider = own * (1 + 40 * 0.0012);
  const r = bestAspect([own / 2, wider / 2], pair("t", `${own}/1`));
  assert.equal(r.aspect, wider);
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
  assert.equal(nearestCount(5, [6, 4]), 4); // whatever the order of the list
  assert.equal(nearestCount(12, [2, 3, 9]), 9);
  assert.equal(nearestCount(1, [2, 3]), 2);
  assert.equal(nearestCount(3, []), null);
});

test("resolveTemplate: auto picks a template with the right count and raises no flag", () => {
  const r = resolveTemplate(null, [1.5, 0.67, 1], defaults);
  assert.equal(r.template!.count, 3);
  assert.equal(r.mismatch, false);
  assert.equal(r.unknownId, false);
  assert.deepEqual(r.overflow, []);
});

test("resolveTemplate: explicit id with matching count is used and raises no flag", () => {
  const r = resolveTemplate("3b", [1.5, 0.67, 1], defaults);
  assert.equal(r.template!.id, "3b");
  assert.equal(r.mismatch, false);
  assert.equal(r.unknownId, false);
  assert.deepEqual(r.overflow, []);
});

test("resolveTemplate: count mismatch uses nearest fit, flags it as a mismatch only, never drops images", () => {
  const fewer = resolveTemplate("4a", [1.5, 0.67, 1], defaults);
  assert.equal(fewer.template!.count, 3);
  assert.equal(fewer.mismatch, true);
  assert.equal(fewer.unknownId, false);
  assert.deepEqual(fewer.overflow, []);
  const more = resolveTemplate("3b", [1, 1, 1, 1, 1], defaults);
  assert.equal(more.template!.count, 5);
  assert.equal(more.mismatch, true);
  assert.equal(more.unknownId, false);
});

test("resolveTemplate: no templates at all gives no template", () => {
  const r = resolveTemplate(null, [1.5, 1.5], []);
  assert.deepEqual(r, { template: null, mismatch: false, unknownId: false, overflow: [], aspect: null });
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
  assert.deepEqual(r, { ...resolveTemplate(null, [1.5, 0.67, 1], defaults), unknownId: true }); // otherwise exactly Auto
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
  // A height multiplier of zero or less is ignored rather than dividing by it.
  assert.equal(collageAspect(r, 0), base);
  assert.equal(collageAspect(r, -2), base);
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

test("collageGeometry: Auto lays out the pictures' real shapes, not the shape assumed for unknown ones", () => {
  // Two portraits sit side by side (2a); two unknown pictures, taken as 3:2, would be stacked (2b).
  const portraits = [0.67, 0.67];
  const g = collageGeometry(null, portraits, defaults, {}, 1);
  const r = resolveTemplate(null, portraits, defaults);
  assert.deepEqual(g.imageAspects, portraits);
  assert.equal(g.template?.id, "2a");
  assert.equal(r.template?.id, "2a");
  near(g.shape!, r.aspect!);
  assert.deepEqual(g.cells, cellAspects(get("2a"), r.aspect!));
  assert.equal(collageGeometry(null, [undefined, undefined], defaults, {}, 1).template?.id, "2b");
});

test("collageGeometry: only missing, non-finite or non-positive shapes are replaced by UNKNOWN_ASPECT", () => {
  const g = collageGeometry(null, [2, undefined, Infinity, -1, 0.5], defaults, {}, 1);
  assert.deepEqual(g.imageAspects, [2, UNKNOWN_ASPECT, UNKNOWN_ASPECT, UNKNOWN_ASPECT, 0.5]);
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
