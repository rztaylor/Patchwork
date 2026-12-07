import test from "node:test";
import assert from "node:assert/strict";
import { parseParams, findImageRuns, standsAlone } from "../src/core/params.ts";
import { floatFits, floatWidth, findFloatLines, findFloatablePictures, floatableAt, alignEditAt, FLOAT_WIDTH_RANGE } from "../src/core/float.ts";
import { DEFAULT_SETTINGS, sanitizeSettings } from "../src/core/settings.ts";

test("pw:float takes left or right; anything else is ignored", () => {
  assert.equal(parseParams(["pw:float=left"]).float, "left");
  assert.equal(parseParams(["pw:float=Right"]).float, "right");
  assert.equal(parseParams(["pw:float=up"]).float, undefined);
  assert.equal(parseParams(["pw:float"]).float, undefined);
  assert.equal(parseParams(["pw:float=up"]).caption, undefined); // never shown as a caption
});

test("pw:float takes an optional width after a comma: a percentage clamped to 20..60", () => {
  const p = parseParams(["pw:float=right,30"]);
  assert.equal(p.float, "right");
  assert.equal(p.floatWidth, 30);
  assert.equal(parseParams(["pw:float=left, 35%"]).floatWidth, 35);
  assert.equal(parseParams(["pw:float=left,90"]).floatWidth, 60);
  assert.equal(parseParams(["pw:float=left,5"]).floatWidth, 20);
  assert.equal(parseParams(["pw:float=left,33.6"]).floatWidth, 34);
  assert.equal(parseParams(["pw:float=right"]).floatWidth, undefined);
});

test("pw:float: a bad width is ignored and the side kept; a bad side ignores the whole value", () => {
  const p = parseParams(["pw:float=right,wide"]);
  assert.equal(p.float, "right");
  assert.equal(p.floatWidth, undefined);
  assert.equal(parseParams(["pw:float=right,"]).float, "right");
  const q = parseParams(["pw:float=up,30"]);
  assert.equal(q.float, undefined);
  assert.equal(q.floatWidth, undefined);
});

test("a bare number stays Obsidian's width; pw:width is not a parameter", () => {
  const p = parseParams(["Caption", "300", "pw:float=left,30"]);
  assert.equal(p.width, 300);
  assert.equal(p.floatWidth, 30);
  assert.equal(p.caption, "Caption");
  assert.equal(parseParams(["pw:float=left", "pw:width=30"]).floatWidth, undefined);
});

test("floatWidth: the picture's own width, else the default", () => {
  assert.equal(floatWidth(parseParams(["pw:float=left,25"]), 40), 25);
  assert.equal(floatWidth(parseParams(["pw:float=left"]), 40), 40);
  assert.equal(floatWidth(parseParams(["pw:float=left"]), 99), FLOAT_WIDTH_RANGE[1]);
});

test("a floated picture stands alone: it never joins an auto-gallery, like pw:solo", () => {
  assert.equal(standsAlone(parseParams(["pw:float=right"])), true);
  assert.equal(standsAlone(parseParams(["pw:solo"])), true);
  assert.equal(standsAlone(parseParams(["pw:float=up"])), false);
  assert.equal(standsAlone(parseParams([])), false);
  const runs = findImageRuns(["![[a.jpg]]", "![[b.jpg|pw:float=right]]", "![[c.jpg]]", "![[d.jpg]]"]);
  assert.deepEqual(runs.map((r) => [r.startLine, r.endLine]), [[2, 3]]);
});

test("floatFits: at least 16em of text must be left beside the picture and its gap", () => {
  // 16px text: a 40% picture needs (16 + 1) / 0.6 = 28.33em = 453px of column.
  assert.equal(floatFits(700, 40, 16), true);
  assert.equal(floatFits(454, 40, 16), true);
  assert.equal(floatFits(452, 40, 16), false);
  assert.equal(floatFits(350, 40, 16), false); // a phone
  assert.equal(floatFits(700, 60, 16), true); // 680px needed
  assert.equal(floatFits(670, 60, 16), false);
  assert.equal(floatFits(0, 40, 16), false); // not laid out yet
});

test("findFloatLines: a floated picture on a top-level line, with its side and width", () => {
  const found = findFloatLines([
    "Intro.",
    "",
    "![[a.jpg|Caption|pw:float=right]]",
    "Text after it.",
    "",
    "![B|pw:float=left,30](b.jpg)",
  ], 40);
  assert.deepEqual(found, [
    { line: 2, from: 0, to: 33, side: "right", width: 40 },
    { line: 5, from: 0, to: 28, side: "left", width: 30 },
  ]);
});

test("findFloatLines: a picture in the middle of a line keeps its position on the line", () => {
  const found = findFloatLines(["Some text ![[a.jpg|pw:float=left]] more."], 40);
  assert.deepEqual(found.map((f) => [f.from, f.to]), [[10, 34]]);
});

test("findFloatLines: ignored in lists, quotes and callouts, tables, code, frontmatter and links", () => {
  const text = [
    "---",
    "cover: ![[f.jpg|pw:float=left]]",
    "---",
    "- ![[a.jpg|pw:float=right]]",
    "  ![[b.jpg|pw:float=right]]",
    "lazy ![[c.jpg|pw:float=right]]",
    "",
    "> ![[d.jpg|pw:float=right]]",
    "> [!collage]",
    "",
    "| ![[e.jpg\\|pw:float=right]] |",
    "",
    "```",
    "![[g.jpg|pw:float=right]]",
    "```",
    "",
    "[![[h.jpg|pw:float=right]]](https://example.com)",
    "    ![[i.jpg|pw:float=right]]",
    "1. ![[j.jpg|pw:float=left]]",
    "",
    "![[ok.jpg|pw:float=left]]",
  ];
  assert.deepEqual(findFloatLines(text, 40).map((f) => f.line), [20]);
});

test("findFloatLines: a bad side is not a float", () => {
  assert.deepEqual(findFloatLines(["![[a.jpg|pw:float=up]]"], 40), []);
});

test("settings: default float width 40, kept to 20..60 in steps of 5", () => {
  assert.equal(DEFAULT_SETTINGS.floatWidth, 40);
  assert.equal(sanitizeSettings({ floatWidth: 90 }).floatWidth, 60);
  assert.equal(sanitizeSettings({ floatWidth: 33 }).floatWidth, 35);
  assert.equal(sanitizeSettings({ floatWidth: "x" }).floatWidth, 40);
});

test("findFloatablePictures: every single top-level picture, floated or not, with its side if any", () => {
  const found = findFloatablePictures([
    "![[a.jpg|Caption]]",
    "Text after it.",
    "",
    "![[b.jpg|pw:float=left,30]]",
  ], 40, null);
  assert.deepEqual(found, [
    { line: 0, from: 0, to: 18, side: undefined, center: false, width: 40 },
    { line: 3, from: 0, to: 27, side: "left", center: false, width: 30 },
  ]);
});

test("findFloatablePictures: pictures in an auto-gallery are left out while galleries are on", () => {
  const lines = ["![[a.jpg]]", "![[b.jpg]]", "", "![[c.jpg]]", "", "![[d.jpg|pw:float=right]]", "![[e.jpg]]"];
  assert.deepEqual(findFloatablePictures(lines, 40, { sameLine: false }).map((p) => p.line), [3, 5, 6]);
  assert.deepEqual(findFloatablePictures(lines, 40, null).map((p) => p.line), [0, 1, 3, 5, 6]);
  // Several on one line form a gallery only with same-line detection on.
  assert.deepEqual(findFloatablePictures(["![[a.jpg]] ![[b.jpg]]"], 40, { sameLine: true }), []);
  assert.equal(findFloatablePictures(["![[a.jpg]] ![[b.jpg]]"], 40, { sameLine: false }).length, 2);
});

test("findFloatablePictures: the same places as findFloatLines are left out", () => {
  const lines = ["- ![[a.jpg]]", "> ![[b.jpg]]", "| ![[c.jpg]] |", "", "[![[d.jpg]]](https://example.com)", "    ![[e.jpg]]"];
  assert.deepEqual(findFloatablePictures(lines, 40, null), []);
});

test("floatableAt: the picture under the cursor, or the only one on the line", () => {
  const pictures = findFloatablePictures(["![[a.jpg]] and ![[b.jpg]]", "", "Text ![[c.jpg]]", "", "Text only"], 40, null);
  assert.equal(floatableAt(pictures, 0, 3)?.from, 0);
  assert.equal(floatableAt(pictures, 0, 17)?.from, 15);
  assert.equal(floatableAt(pictures, 0, 12), undefined); // between two pictures
  assert.equal(floatableAt(pictures, 2, 0)?.from, 5); // the only one on its line
  assert.equal(floatableAt(pictures, 4, 2), undefined);
});

test("alignEditAt: the replacement for the picture at a spot, or null where nothing can float", () => {
  const lines = ["Intro.", "", "Text ![[a.jpg|Cap]] more", "", "![[b.jpg]]", "![[c.jpg]]"];
  assert.deepEqual(alignEditAt(lines, 2, 7, "right", 40, null), { line: 2, from: 5, to: 19, insert: "![[a.jpg|Cap|pw:float=right,40]]" });
  assert.equal(alignEditAt(lines, 0, 0, "left", 40, null), null);
  assert.equal(alignEditAt(lines, 4, 0, "left", 40, { sameLine: false }), null); // in a gallery
  assert.equal(alignEditAt(lines, 4, 0, "left", 40, null)?.insert, "![[b.jpg|pw:float=left,40]]");
  // Already as asked: no edit.
  assert.equal(alignEditAt(["![[a.jpg|pw:float=left,30]]"], 0, 0, "left", 40, null), null);
  assert.equal(alignEditAt(["![[a.jpg]]"], 0, 0, null, 40, null), null);
  assert.equal(alignEditAt(["![[a.jpg|pw:float=left,30]]"], 0, 0, null, 40, null)?.insert, "![[a.jpg]]");
});

test("settings: the alignment buttons are on by default and keep a saved choice", () => {
  assert.equal(DEFAULT_SETTINGS.floatControl, true);
  assert.equal(sanitizeSettings({ floatControl: false }).floatControl, false);
  assert.equal(sanitizeSettings({ floatControl: "no" }).floatControl, true);
});

test("pw:center: parsed as a flag, keeps a picture out of galleries", () => {
  assert.equal(parseParams(["pw:center"]).center, true);
  assert.equal(parseParams(["PW:Center"]).center, true);
  assert.equal(parseParams(["Cap"]).center, undefined);
  assert.equal(parseParams(["pw:center"]).caption, undefined); // never shown as a caption
  assert.equal(standsAlone(parseParams(["pw:center"])), true);
  const runs = findImageRuns(["![[a.jpg]]", "![[b.jpg|pw:center]]", "![[c.jpg]]", "![[d.jpg]]"], false);
  assert.deepEqual(runs.map((r) => [r.startLine, r.endLine]), [[2, 3]]);
});

test("findFloatablePictures: a centred picture is reported, in the same places a float may be", () => {
  const found = findFloatablePictures(["![[a.jpg|pw:center]]", "", "![[b.jpg|pw:center|pw:float=right]]", "", "- ![[c.jpg|pw:center]]"], 40, null);
  assert.deepEqual(found.map((p) => [p.line, p.side, p.center]), [[0, undefined, true], [2, "right", true]]);
});

test("alignEditAt: Centre writes pw:center and drops pw:float; Left, Right and None drop pw:center", () => {
  assert.equal(alignEditAt(["![[a.jpg|Cap]]"], 0, 0, "center", 40, null)?.insert, "![[a.jpg|Cap|pw:center]]");
  assert.equal(alignEditAt(["![[a.jpg|pw:float=left,30|Cap]]"], 0, 0, "center", 40, null)?.insert, "![[a.jpg|Cap|pw:center]]");
  assert.equal(alignEditAt(["![[a.jpg|pw:center|Cap]]"], 0, 0, "right", 40, null)?.insert, "![[a.jpg|Cap|pw:float=right,40]]");
  assert.equal(alignEditAt(["![[a.jpg|pw:center|300]]"], 0, 0, null, 40, null)?.insert, "![[a.jpg|300]]");
  assert.equal(alignEditAt(["![The lioness|pw:center](a.jpg)"], 0, 0, null, 40, null)?.insert, "![The lioness](a.jpg)");
  // Already as asked: no edit.
  assert.equal(alignEditAt(["![[a.jpg|pw:center]]"], 0, 0, "center", 40, null), null);
  // A hand-written pw:center beside pw:float: the float wins on screen, so Centre still has work to do.
  assert.equal(alignEditAt(["![[a.jpg|pw:center|pw:float=left]]"], 0, 0, "center", 40, null)?.insert, "![[a.jpg|pw:center]]");
  // Not where a picture cannot be aligned.
  assert.equal(alignEditAt(["- ![[a.jpg]]"], 0, 2, "center", 40, null), null);
});

test("floatWidth: an own width of 0 is clamped to the smallest, not replaced by the default", () => {
  assert.equal(floatWidth({ solo: false, floatWidth: 0 }, 40), 20);
});

test("floatFits: exactly 16em beside the picture fits; no text height never fits", () => {
  assert.equal(floatFits(340, 50, 10), true); // 170 - 10 = 160 = 16em
  assert.equal(floatFits(339, 50, 10), false);
  assert.equal(floatFits(500, 40, 0), false);
});

test("findFloatablePictures: a line of spaces ends a list like a blank line", () => {
  assert.deepEqual(findFloatablePictures(["- item", "   ", "![[a.jpg]]"], 40, null).map((p) => p.line), [2]);
});

test("floatableAt: a cursor on a picture's first or last character picks that picture", () => {
  // "![[a.jpg]]" is 0 to 10, "![[b.jpg]]" 11 to 21.
  const pictures = findFloatablePictures(["![[a.jpg]] ![[b.jpg]]"], 40, null);
  assert.deepEqual(pictures.map((p) => [p.from, p.to]), [[0, 10], [11, 21]]);
  assert.equal(floatableAt(pictures, 0, 0)?.from, 0);
  assert.equal(floatableAt(pictures, 0, 10)?.from, 0);
  assert.equal(floatableAt(pictures, 0, 11)?.from, 11);
  assert.equal(floatableAt(pictures, 0, 21)?.from, 11);
  assert.equal(floatableAt(pictures, 0, 22), undefined);
  assert.equal(floatableAt(pictures, 1, 0), undefined); // no picture on that line
});

test("findFloatablePictures: only a picture both opened by [ and closed by ]( is a link", () => {
  const at = (line: string) => findFloatablePictures([line], 40, null).map((p) => p.from);
  assert.deepEqual(at("[![[a.jpg]]](https://example.com)"), []);
  assert.deepEqual(at("[![[a.jpg]] text"), [1]); // a [ before, no ]( after
  assert.deepEqual(at("![[a.jpg]]](https://example.com)"), [0]); // a ]( after, no [ before
  assert.deepEqual(at("x ![[a.jpg]]](https://example.com)"), [2]);
});
