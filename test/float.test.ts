import test from "node:test";
import assert from "node:assert/strict";
import { findImageRuns } from "../src/core/galleryRuns.ts";
import { parseParams, standsAlone } from "../src/core/params.ts";
import { alignOf, cropPosition, singleCaptionOf, singleCropOf, floatFits, floatWidth, findFloatLines, findFloatablePictures, floatableAt, alignEditAt, alignChoicesAt, FLOAT_WIDTH_PRESETS, FLOAT_WIDTH_RANGE, widthChoices } from "../src/core/float.ts";
import { setEmbedFloatWidth } from "../src/core/embedEdit.ts";
import { DEFAULT_SETTINGS, sanitizeSettings } from "../src/core/settings.ts";
import { readNote } from "./read-note.ts";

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
  const found = findFloatLines(readNote([
    "Intro.",
    "",
    "![[a.jpg|Caption|pw:float=right]]",
    "Text after it.",
    "",
    "![B|pw:float=left,30](b.jpg)",
  ]), 40);
  assert.deepEqual(found, [
    { line: 2, from: 0, to: 33, side: "right", width: 40 },
    { line: 5, from: 0, to: 28, side: "left", width: 30 },
  ]);
});

test("findFloatLines: a picture in the middle of a line keeps its position on the line", () => {
  const found = findFloatLines(readNote(["Some text ![[a.jpg|pw:float=left]] more."]), 40);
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
  assert.deepEqual(findFloatLines(readNote(text), 40).map((f) => f.line), [20]);
});

test("findFloatLines: a bad side is not a float", () => {
  assert.deepEqual(findFloatLines(readNote(["![[a.jpg|pw:float=up]]"]), 40), []);
});

test("settings: default float width 40, kept to 20..60 in steps of 5", () => {
  assert.equal(DEFAULT_SETTINGS.floatWidth, 40);
  assert.equal(sanitizeSettings({ floatWidth: 90 }).floatWidth, 60);
  assert.equal(sanitizeSettings({ floatWidth: 33 }).floatWidth, 35);
  assert.equal(sanitizeSettings({ floatWidth: "x" }).floatWidth, 40);
});

test("findFloatablePictures: every single top-level picture, floated or not, with its side if any", () => {
  const found = findFloatablePictures(readNote([
    "![[a.jpg|Caption]]",
    "Text after it.",
    "",
    "![[b.jpg|pw:float=left,30]]",
  ]), 40, null);
  assert.deepEqual(found, [
    { line: 0, from: 0, to: 18, side: undefined, center: false, width: 40 },
    { line: 3, from: 0, to: 27, side: "left", center: false, width: 30 },
  ]);
});

test("findFloatablePictures: pictures in an auto-gallery are left out while galleries are on", () => {
  const lines = ["![[a.jpg]]", "![[b.jpg]]", "", "![[c.jpg]]", "", "![[d.jpg|pw:float=right]]", "![[e.jpg]]"];
  assert.deepEqual(findFloatablePictures(readNote(lines), 40, { sameLine: false }).map((p) => p.line), [3, 5, 6]);
  assert.deepEqual(findFloatablePictures(readNote(lines), 40, null).map((p) => p.line), [0, 1, 3, 5, 6]);
  // Several on one line form a gallery only with same-line detection on.
  assert.deepEqual(findFloatablePictures(readNote(["![[a.jpg]] ![[b.jpg]]"]), 40, { sameLine: true }), []);
  assert.equal(findFloatablePictures(readNote(["![[a.jpg]] ![[b.jpg]]"]), 40, { sameLine: false }).length, 2);
});

test("findFloatablePictures: the same places as findFloatLines are left out", () => {
  const lines = ["- ![[a.jpg]]", "> ![[b.jpg]]", "| ![[c.jpg]] |", "", "[![[d.jpg]]](https://example.com)", "    ![[e.jpg]]"];
  assert.deepEqual(findFloatablePictures(readNote(lines), 40, null), []);
});

test("floatableAt: the picture under the cursor, or the only one on the line", () => {
  const pictures = findFloatablePictures(readNote(["![[a.jpg]] and ![[b.jpg]]", "", "Text ![[c.jpg]]", "", "Text only"]), 40, null);
  assert.equal(floatableAt(pictures, 0, 3)?.from, 0);
  assert.equal(floatableAt(pictures, 0, 17)?.from, 15);
  assert.equal(floatableAt(pictures, 0, 12), undefined); // between two pictures
  assert.equal(floatableAt(pictures, 2, 0)?.from, 5); // the only one on its line
  assert.equal(floatableAt(pictures, 4, 2), undefined);
});

test("alignEditAt: the replacement for the picture at a spot, or null where nothing can float", () => {
  const lines = ["Intro.", "", "Text ![[a.jpg|Cap]] more", "", "![[b.jpg]]", "![[c.jpg]]"];
  assert.deepEqual(alignEditAt(readNote(lines), 2, 7, "right", 40, null), { line: 2, from: 5, to: 19, insert: "![[a.jpg|Cap|pw:float=right,40]]" });
  assert.equal(alignEditAt(readNote(lines), 0, 0, "left", 40, null), null);
  assert.equal(alignEditAt(readNote(lines), 4, 0, "left", 40, { sameLine: false }), null); // in a gallery
  assert.equal(alignEditAt(readNote(lines), 4, 0, "left", 40, null)?.insert, "![[b.jpg|pw:float=left,40]]");
  // Already as asked: no edit.
  assert.equal(alignEditAt(readNote(["![[a.jpg|pw:float=left,30]]"]), 0, 0, "left", 40, null), null);
  assert.equal(alignEditAt(readNote(["![[a.jpg]]"]), 0, 0, null, 40, null), null);
  assert.equal(alignEditAt(readNote(["![[a.jpg|pw:float=left,30]]"]), 0, 0, null, 40, null)?.insert, "![[a.jpg]]");
});

test("settings: the Patchwork button is on by default and keep a saved choice", () => {
  assert.equal(DEFAULT_SETTINGS.pictureButton, true);
  assert.equal(sanitizeSettings({ pictureButton: false }).pictureButton, false);
  assert.equal(sanitizeSettings({ pictureButton: "no" }).pictureButton, true);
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
  const found = findFloatablePictures(readNote(["![[a.jpg|pw:center]]", "", "![[b.jpg|pw:center|pw:float=right]]", "", "- ![[c.jpg|pw:center]]"]), 40, null);
  assert.deepEqual(found.map((p) => [p.line, p.side, p.center]), [[0, undefined, true], [2, "right", true]]);
});

test("alignEditAt: Centre writes pw:center and drops pw:float; Left, Right and None drop pw:center", () => {
  assert.equal(alignEditAt(readNote(["![[a.jpg|Cap]]"]), 0, 0, "center", 40, null)?.insert, "![[a.jpg|Cap|pw:center]]");
  assert.equal(alignEditAt(readNote(["![[a.jpg|pw:float=left,30|Cap]]"]), 0, 0, "center", 40, null)?.insert, "![[a.jpg|Cap|pw:center]]");
  assert.equal(alignEditAt(readNote(["![[a.jpg|pw:center|Cap]]"]), 0, 0, "right", 40, null)?.insert, "![[a.jpg|Cap|pw:float=right,40]]");
  assert.equal(alignEditAt(readNote(["![[a.jpg|pw:center|300]]"]), 0, 0, null, 40, null)?.insert, "![[a.jpg|300]]");
  assert.equal(alignEditAt(readNote(["![The lioness|pw:center](a.jpg)"]), 0, 0, null, 40, null)?.insert, "![The lioness](a.jpg)");
  // Already as asked: no edit.
  assert.equal(alignEditAt(readNote(["![[a.jpg|pw:center]]"]), 0, 0, "center", 40, null), null);
  // A hand-written pw:center beside pw:float: the float wins on screen, so Centre still has work to do.
  assert.equal(alignEditAt(readNote(["![[a.jpg|pw:center|pw:float=left]]"]), 0, 0, "center", 40, null)?.insert, "![[a.jpg|pw:center]]");
  // Not where a picture cannot be aligned.
  assert.equal(alignEditAt(readNote(["- ![[a.jpg]]"]), 0, 2, "center", 40, null), null);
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
  assert.deepEqual(findFloatablePictures(readNote(["- item", "   ", "![[a.jpg]]"]), 40, null).map((p) => p.line), [2]);
});

test("floatableAt: a cursor on a picture's first or last character picks that picture", () => {
  // "![[a.jpg]]" is 0 to 10, "![[b.jpg]]" 11 to 21.
  const pictures = findFloatablePictures(readNote(["![[a.jpg]] ![[b.jpg]]"]), 40, null);
  assert.deepEqual(pictures.map((p) => [p.from, p.to]), [[0, 10], [11, 21]]);
  assert.equal(floatableAt(pictures, 0, 0)?.from, 0);
  assert.equal(floatableAt(pictures, 0, 10)?.from, 0);
  assert.equal(floatableAt(pictures, 0, 11)?.from, 11);
  assert.equal(floatableAt(pictures, 0, 21)?.from, 11);
  assert.equal(floatableAt(pictures, 0, 22), undefined);
  assert.equal(floatableAt(pictures, 1, 0), undefined); // no picture on that line
});

test("findFloatablePictures: only a picture both opened by [ and closed by ]( is a link", () => {
  const at = (line: string) => findFloatablePictures(readNote([line]), 40, null).map((p) => p.from);
  assert.deepEqual(at("[![[a.jpg]]](https://example.com)"), []);
  assert.deepEqual(at("[![[a.jpg]] text"), [1]); // a [ before, no ]( after
  assert.deepEqual(at("![[a.jpg]]](https://example.com)"), [0]); // a ]( after, no [ before
  assert.deepEqual(at("x ![[a.jpg]]](https://example.com)"), [2]);
});

test("setEmbedFloatWidth changes only the width of a float, and leaves other embeds alone", () => {
  assert.equal(setEmbedFloatWidth("![[a.jpg|Cap|pw:float=right,40|300]]", 25), "![[a.jpg|Cap|pw:float=right,25|300]]");
  assert.equal(setEmbedFloatWidth("![[a.jpg|pw:float=left]]", 50), "![[a.jpg|pw:float=left,50]]");
  assert.equal(setEmbedFloatWidth("![Cap|pw:float=left,30](a.jpg)", 33), "![Cap|pw:float=left,33](a.jpg)");
  assert.equal(setEmbedFloatWidth("![[a.jpg|pw:center]]", 33), "![[a.jpg|pw:center]]");
});

test("widthChoices are the presets, plus a width of its own", () => {
  assert.deepEqual(widthChoices(40), [25, 33, 40, 50]);
  assert.deepEqual(widthChoices(30), [25, 30, 33, 40, 50]);
  assert.deepEqual(widthChoices(null), [25, 33, 40, 50]);
});

test("alignOf: a float wins over centring, and a picture with neither has none", () => {
  assert.equal(alignOf(parseParams(["pw:float=right"])), "right");
  assert.equal(alignOf(parseParams(["pw:center"])), "center");
  assert.equal(alignOf(parseParams(["pw:float=left", "pw:center"])), "left");
  assert.equal(alignOf(parseParams(["Caption"])), null);
});

test("alignChoicesAt: the current alignment is marked, and choosing it changes nothing", () => {
  const lines = ["Text.", "", "![[a.jpg|pw:center]]", "", "More."];
  const c = alignChoicesAt(readNote(lines), 2, 0, 40, { sameLine: true })!;
  assert.deepEqual(c.align.map((a) => [a.value, a.current]), [["left", false], ["center", true], ["right", false], [null, false]]);
  assert.equal(c.align[1].edit, null);
  assert.equal(c.align[0].edit!.insert, "![[a.jpg|pw:float=left,40]]");
  assert.equal(c.align[3].edit!.insert, "![[a.jpg]]");
  assert.deepEqual(c.width, [], "no width for a picture that is not floated");
});

test("alignChoicesAt: a floated picture gets the width presets, its own width ticked", () => {
  const c = alignChoicesAt(readNote(["![[a.jpg|pw:float=right]]"]), 0, 0, 40, null)!;
  assert.deepEqual(c.width.map((w) => w.value), [...FLOAT_WIDTH_PRESETS]);
  assert.deepEqual(c.width.filter((w) => w.current).map((w) => w.value), [40], "the default width counts as current");
  assert.equal(c.width.find((w) => w.value === 33)!.edit!.insert, "![[a.jpg|pw:float=right,33]]");
});

test("alignChoicesAt: a width typed by hand is listed in order and ticked, and kept", () => {
  const c = alignChoicesAt(readNote(["![[a.jpg|pw:float=left,37]]"]), 0, 0, 40, null)!;
  assert.deepEqual(c.width.map((w) => w.value), [25, 33, 37, 40, 50]);
  const own = c.width.find((w) => w.value === 37)!;
  assert.equal(own.current, true);
  assert.equal(own.edit, null);
});

test("alignChoicesAt: the right picture on a shared line, and none for pictures that cannot float", () => {
  const two = ["![[a.jpg]] ![[b.jpg|pw:float=left,30]]"];
  assert.equal(alignChoicesAt(readNote(two), 0, 1, 40, null)!.align[0].current, true);
  assert.equal(alignChoicesAt(readNote(two), 0, 0, 40, null)!.align[3].current, true);
  assert.deepEqual(alignChoicesAt(readNote(two), 0, 1, 40, null)!.align[2].edit, { line: 0, from: 11, to: 38, insert: "![[b.jpg|pw:float=right,30]]" });
  assert.equal(alignChoicesAt(readNote(["![[a.jpg]]", "![[b.jpg]]"]), 0, 0, 40, { sameLine: true }), null, "in a gallery");
  assert.equal(alignChoicesAt(readNote(["- ![[a.jpg]]"]), 0, 0, 40, null), null, "in a list");
  assert.equal(alignChoicesAt(readNote(["Text"]), 0, 0, 40, null), null);
});

test("singleCropOf: a picture's pw:crop gives its shape and focus; none without pw:crop", () => {
  assert.equal(singleCropOf(parseParams(["Caption"])), undefined);
  assert.deepEqual(singleCropOf(parseParams(["pw:crop=3:2"])), { ratio: "3 / 2", aspect: 1.5, focus: { x: 50, y: 50 } });
  assert.deepEqual(singleCropOf(parseParams(["pw:crop=1:1", "pw:focus=20,80"])), { ratio: "1 / 1", aspect: 1, focus: { x: 20, y: 80 } });
  assert.equal(singleCropOf({ solo: false, crop: { w: 0, h: 2 } }), undefined);
  assert.equal(singleCropOf({ solo: false, crop: { w: 2, h: 0 } }), undefined);
});

test("cropPosition: the focus point is kept as centred as the crop allows", () => {
  const square = singleCropOf(parseParams(["pw:crop=1:1", "pw:focus=0,50"]))!;
  // A 2:1 picture cropped square shows half its width: focus at the left edge pins it left.
  assert.equal(cropPosition(square, 2), "0% 50%");
  const right = singleCropOf(parseParams(["pw:crop=1:1", "pw:focus=75,50"]))!;
  assert.equal(cropPosition(right, 2), "100% 50%");
  const mid = singleCropOf(parseParams(["pw:crop=1:1", "pw:focus=60,50"]))!;
  assert.equal(cropPosition(mid, 2), "70% 50%");
  // A tall picture cropped wide moves along its height only.
  const wide = singleCropOf(parseParams(["pw:crop=16:9", "pw:focus=10,30"]))!;
  assert.match(cropPosition(wide, 0.75), /^50% \d+(\.\d+)?%$/);
  // Before the image has a shape, the centre.
  assert.equal(cropPosition(square, NaN), "50% 50%");
});

test("findFloatablePictures: a single picture carries its crop when it has pw:crop", () => {
  const found = findFloatablePictures(readNote(["![[a.jpg|pw:crop=4:3|pw:focus=30,40]]", "", "![[b.jpg]]"]), 40, { sameLine: false });
  assert.deepEqual(found[0].crop, { ratio: "4 / 3", aspect: 4 / 3, focus: { x: 30, y: 40 } });
  assert.equal("crop" in found[1], false);
  // Floated lines leave the crop out.
  assert.equal("crop" in findFloatLines(readNote(["![[a.jpg|pw:float=left|pw:crop=1:1]]"]), 40)[0], false);
});

test("singleCaptionOf: shown only with pw:captions and a caption to show", () => {
  assert.equal(singleCaptionOf(parseParams(["Dawn", "pw:captions"])), "Dawn");
  assert.equal(singleCaptionOf(parseParams(["Dawn"])), undefined);
  assert.equal(singleCaptionOf(parseParams(["pw:captions"])), undefined);
  // A file name is not a caption (Obsidian puts it in the alt text of a picture with none).
  assert.equal(singleCaptionOf(parseParams(["a.jpg", "pw:captions"])), undefined);
});

test("findFloatablePictures carries a shown caption; findFloatLines leaves it out", () => {
  const lines = ["![[a.jpg|Dawn|pw:float=left|pw:captions]]"];
  assert.equal(findFloatablePictures(readNote(lines), 40, null)[0].caption, "Dawn");
  assert.equal("caption" in findFloatLines(readNote(lines), 40)[0], false);
});

test("noFloatSelector: one selector naming every place a picture may not float, in core's order (PAT-169)", async () => {
  const { NO_FLOAT_PLACES, noFloatSelector } = await import("../src/core/float.ts");
  assert.deepEqual([...NO_FLOAT_PLACES], ["list", "quote", "callout", "table", "link", "gallery", "collage"]);
  assert.equal(noFloatSelector({ list: "li", quote: "blockquote", callout: ".callout", table: "table", link: "a", gallery: ".g", collage: ".c" }), "li, blockquote, .callout, table, a, .g, .c");
});

test("pictures in indented code or under a list item: neither a gallery nor floatable (PAT-222)", () => {
  const ON = { sameLine: true };
  const notes = [
    ["Text", "", "    ![[a.jpg]]", "    ![[b.jpg]]"],
    ["- item", "  ![[a.jpg]]", "  ![[b.jpg]]"],
    ["1. item", "", "    ![[a.jpg|pw:float=left]]", "    ![[b.jpg]]"],
    ["- item", "", "\t![[a.jpg]]"],
  ];
  for (const lines of notes) {
    assert.deepEqual(findImageRuns(lines, true), [], lines.join("|"));
    assert.deepEqual(findFloatablePictures(readNote(lines), 40, ON), [], lines.join("|"));
    assert.deepEqual(findFloatablePictures(readNote(lines), 40, null), [], lines.join("|"));
    assert.equal(alignChoicesAt(readNote(lines), lines.length - 1, 0, 40, ON), null, lines.join("|"));
  }
});

test("findFloatablePictures: an unindented line straight after a list item or quote belongs to it; a code block ends it", () => {
  const at = (lines: string[]) => findFloatablePictures(readNote(lines), 40, null).map((p) => p.line);
  assert.deepEqual(at(["- item", "![[a.jpg]]", "more ![[b.jpg]]", "", "![[c.jpg]]"]), [4]);
  assert.deepEqual(at(["> quote", "![[a.jpg]]", "## Title", "![[b.jpg]]"]), [3]);
  assert.deepEqual(at(["- item", "  under", "![[a.jpg]]"]), []);
  assert.deepEqual(at(["> quote", "```", "![[x.jpg]]", "```", "![[a.jpg]]"]), [4]);
  // An indented line of a top-level paragraph is left alone, as Live Preview may draw it as code.
  assert.deepEqual(at(["Text", " ![[a.jpg]]", "![[b.jpg]]"]), [2]);
});
