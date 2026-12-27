// One reading of a note (PAT-223): the helpers give the same answers from an index as from the lines, and
// the index is read once and never used for other lines.
import test from "node:test";
import assert from "node:assert/strict";
import { cursorBesideBlock, followBlock, readBlockLines } from "../src/core/block.ts";
import { dragSource, dropPicture, dropTargets } from "../src/core/drop.ts";
import { findFloatablePictures } from "../src/core/float.ts";
import { same, setDown, setsDownAs } from "../src/core/noteLines.ts";
import { NoteIndex, readNote } from "../src/core/noteIndex.ts";
import { draftSelection, draftSelectionRange, planDraftInsert } from "../src/core/insertPlan.ts";
import { safeInsertPosition } from "../src/core/selection.ts";

const g = { sameLine: true };
const note = (text: string) => new NoteIndex(text.split("\n"));
const NOTE = "---\ntitle: x\n---\nText\n\n![[a.jpg]]\n![[b.jpg]] ![[c.jpg]]\n\n![[d.jpg]]\n\n> [!collage-2h]\n> ![[e.jpg]]\n> ![[f.jpg]]\n\nEnd";

test("an index is given back as it is; lines are read into a new one", () => {
  const index = note(NOTE);
  assert.equal(readNote(index), index);
  assert.deepEqual(readNote(NOTE.split("\n")).lines, index.lines);
});

test("an index keeps to the lines it was made from, whatever happens to them later", () => {
  const lines = ["![[a.jpg]]", "![[b.jpg]]"];
  const index = new NoteIndex(lines);
  lines.unshift("```");
  assert.deepEqual(index.lines, ["![[a.jpg]]", "![[b.jpg]]"]);
  assert.equal(index.galleryAt(0, true)?.endLine, 1);
});

test("each part of the note is worked out once", () => {
  const index = note(NOTE);
  assert.equal(index.editorKinds, index.editorKinds);
  assert.equal(index.writingKinds, index.editorKinds);
  assert.equal(index.chunks, index.chunks);
  assert.equal(index.galleries(true).runs, index.galleries(true).runs);
  assert.equal(index.collageAt(11), index.collageAt(12));
  const source = dragSource(index, { line: 6, index: 1 }, g);
  assert.equal(source?.kind === "gallery" && source.run, index.galleries(true).runs[0]);
});

test("a first line of `---` that nothing closes: properties to the editor, a divider for writing", () => {
  const index = note("---\n![[a.jpg]]\n![[b.jpg]]");
  assert.deepEqual(index.editorKinds, ["properties", "properties", "properties"]);
  assert.deepEqual(index.writingKinds, ["break", "text", "text"]);
  assert.equal(index.bodyStart, 3);
  assert.deepEqual(index.galleries(true).runs, []);
  assert.deepEqual(safeInsertPosition(index, { line: 1, ch: 0 }), { line: 1, ch: 0 });
});

test("chunks: the lines between blank ones, whole code fences, and nothing of the properties", () => {
  assert.deepEqual(note("Text").chunks, [{ start: 0, end: 0 }]);
  assert.deepEqual(note("---\na: 1\n---\nOne\ntwo\n\n \n```\nx\n\ny\n```\n").chunks, [{ start: 3, end: 4 }, { start: 7, end: 11 }]);
  assert.deepEqual(note("\n").chunks, []);
});

test("galleries are kept apart by whether pictures on one line count", () => {
  const index = note(NOTE);
  assert.deepEqual(index.galleries(true).runs.map((r) => [r.startLine, r.endLine]), [[5, 6]]);
  assert.deepEqual(index.galleries(false).runs, []);
  assert.equal(index.galleryAt(5, false), undefined);
  assert.deepEqual([4, 5, 6, 7].map((i) => index.galleryAt(i, true)?.startLine), [undefined, 5, 5, undefined]);
});

test("collageAt: every line of a collage's quote block, no other quote, and never code", () => {
  const index = note("> [!note]\n> x\n\n> [!collage]\n> ![[a.jpg]]\n\n```\n> [!collage]\n```\nText");
  assert.deepEqual(index.lines.map((_, i) => index.collageAt(i)?.start), [undefined, undefined, undefined, 3, 3, undefined, undefined, undefined, undefined, undefined]);
  assert.equal(index.collageAt(4)?.end, 4);
  assert.equal(index.collageAt(-1), undefined);
  assert.equal(index.collageAt(99), undefined);
});

test("the helpers answer alike from an index and from the lines", () => {
  const lines = NOTE.split("\n");
  const index = new NoteIndex(lines);
  lines.forEach((_, line) => {
    assert.deepEqual(readBlockLines(index, line, true), readBlockLines(lines, line, true));
    assert.deepEqual(cursorBesideBlock(index, line, line, true, true), cursorBesideBlock(lines, line, line, true, true));
    const at = { line, index: 0 };
    assert.deepEqual(dropTargets(index, at, g), dropTargets(lines, at, g));
    for (const target of dropTargets(lines, at, g)) assert.deepEqual(dropPicture(index, at, g, target), dropPicture(lines, at, g, target));
  });
  assert.deepEqual(findFloatablePictures(index, 40, g), findFloatablePictures(lines, 40, g));
});

test("following a block takes the two versions of the note as text or as indexes", () => {
  const after = `![[a.jpg]]\n![[z.jpg]]\n\n${NOTE.replace("---\ntitle: x\n---\n", "")}`;
  const pos = NOTE.indexOf("![[a.jpg]]");
  const want = after.lastIndexOf("![[a.jpg]]");
  for (const mapped of [0, 10, 11, after.length]) {
    assert.equal(followBlock(NOTE, pos, after, mapped, true), want);
    assert.equal(followBlock(note(NOTE), pos, note(after), mapped, true), want);
  }
  // The last place on a line is still that line.
  assert.equal(followBlock(NOTE, NOTE.indexOf("\n\n![[d"), after, 0, true), want);
  // A place past the end is on the last line.
  assert.equal(followBlock("Text\n\n![[a.jpg]]\n![[b.jpg]]", 99, "![[a.jpg]]\n![[b.jpg]]", 7, true), 7);
  assert.equal(followBlock("Text\n\n![[a.jpg]]\n![[b.jpg]]", 99, "![[a.jpg]]\n![[b.jpg]]\n\nText", 99, true), 0);
});

test("setsDownAs: tells for every place what setting the line down there would show", () => {
  const cases: [string[], string[], string][] = [
    [["a", "", "P", "", "b"], ["a", "", "b"], "P"],
    [["P", "", "P"], ["P"], "P"],
    [["", "P"], [""], "P"],
    [["P"], [], "P"],
    [["a", "P", "b"], ["a", "b"], "P"],
    [["P", "", "a", "", "a"], ["a", "", "a"], "P"],
    [["a", "", "P ", "", "b"], ["a", "", "b"], "P"],
    [["a", "", "P", "", "b", ""], ["a", "", "b"], "P"],
    [["a", "", "P", "", "c"], ["a", "", "b"], "P"],
    [["c", "", "P", "", "b"], ["a", "", "b"], "P"],
  ];
  for (const [lines, rest, text] of cases) {
    const stays = setsDownAs(lines, rest, text);
    for (let at = -1; at <= rest.length + 1; at++) assert.equal(stays(at), same(setDown(rest, at, text).lines, lines), JSON.stringify([lines, rest, at]));
  }
});

test("inserting a block answers alike from an index and from the lines, with one reading of the note", () => {
  const lines = "Text\n\n- item\n  ![[a.jpg]]\n  ![[b.jpg]]\n  more\n\nEnd".split("\n");
  const index = new NoteIndex(lines);
  const from = { line: 3, ch: 0 }, to = { line: 4, ch: lines[4].length };
  assert.deepEqual(draftSelectionRange(index, from, to, true), draftSelectionRange(lines, from, to, true));
  const { text, embeds } = draftSelection(index, from, to);
  assert.deepEqual({ text, embeds }, draftSelection(lines, from, to));
  const sources = embeds.map((e) => ({ key: e.target, text: e.text }));
  const plan = (note: NoteIndex | string[]) => planDraftInsert({ lines: note, from, to, selected: true, original: text, block: "[BLOCK]", sources, placed: sources });
  assert.deepEqual(plan(index), plan(lines));
  assert.deepEqual(plan(index), { from, to: { line: 5, ch: lines[5].length }, insert: "  more\n\n[BLOCK]" });
});
