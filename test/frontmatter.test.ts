import test from "node:test";
import assert from "node:assert/strict";
import { editorBodyStart, frontmatterClose, frontmatterLines, headLines } from "../src/core/frontmatter.ts";
import { findImageRuns } from "../src/core/galleryRuns.ts";
import { findFloatablePictures } from "../src/core/float.ts";
import { isDisabledByFrontmatter, noteGalleryOverridesFromLines } from "../src/core/noteSettings.ts";
import { safeInsertPosition } from "../src/core/selection.ts";
import { readNote } from "./read-note.ts";

const closed = ["---", "tags: trip", "---", "", "![[a.jpg]]", "![[b.jpg]]"];
// The reproduction from PAT-111: a first line of --- used as a divider, never closed.
const divider = ["---", "Intro under a rule.", "", "![[a.jpg]]", "![[b.jpg]]", "", "![[c.jpg|pw:float=right]]"];
// Image-like lines inside the frontmatter are properties, not pictures.
const imagey = ["---", "![[a.jpg]]", "![[b.jpg]]", "patchwork-gap: 4", "---", "![[c.jpg]]", "![[d.jpg]]"];

test("closed frontmatter ends at its closing line", () => {
  assert.equal(frontmatterClose(closed), 2);
  assert.equal(editorBodyStart(closed), 3);
  assert.deepEqual(frontmatterLines(closed), ["tags: trip"]);
});

test("an opening --- that never closes gives no properties, and the editor shows it all as properties", () => {
  // Obsidian's properties and Reading view read the line as a divider; its editor (Live Preview)
  // reads the rest of the note as unfinished properties, as plain text with no pictures.
  assert.equal(frontmatterClose(divider), -1);
  assert.deepEqual(frontmatterLines(divider), []);
  assert.equal(editorBodyStart(divider), divider.length);
});

test("a note without frontmatter starts its body on the first line", () => {
  assert.equal(editorBodyStart(["text", "---", "a: 1", "---"]), 0);
  assert.equal(editorBodyStart([]), 0);
});

test("a note that is only a --- line has no frontmatter", () => {
  assert.equal(frontmatterClose(["---"]), -1);
  assert.equal(editorBodyStart(["---"]), 1);
  assert.equal(frontmatterClose([]), -1);
});

test("empty frontmatter closes on the second line", () => {
  assert.equal(frontmatterClose(["---", "---", "text"]), 1);
  assert.deepEqual(frontmatterLines(["---", "---", "text"]), []);
});

test("--- with spaces around it still opens and closes frontmatter", () => {
  const lines = ["  ---  ", "a: 1", "\t--- ", "body"];
  assert.equal(frontmatterClose(lines), 2);
  assert.equal(editorBodyStart(lines), 3);
});

test("frontmatter must start on the first line", () => {
  assert.equal(frontmatterClose(["", "---", "a: 1", "---"]), -1);
  assert.equal(frontmatterClose(["text", "---", "a: 1", "---"]), -1);
});

test("a longer rule (----) is not a frontmatter fence", () => {
  assert.equal(frontmatterClose(["----", "a: 1", "----"]), -1);
  assert.equal(frontmatterClose(["---", "a: 1", "----", "---"]), 3);
});

test("head lines stop where frontmatter is settled, and agree with the whole note", () => {
  const at = (lines: string[]) => (i: number) => lines[i];
  assert.deepEqual(headLines(closed.length, at(closed)), ["---", "tags: trip", "---"]);
  assert.deepEqual(headLines(3, at(["text", "---", "x"])), ["text"]);
  assert.deepEqual(headLines(divider.length, at(divider)), divider);
  assert.deepEqual(headLines(0, at([])), []);
  for (const lines of [closed, divider, imagey, ["---"], ["text"]]) {
    const head = headLines(lines.length, at(lines));
    assert.equal(frontmatterClose(head), frontmatterClose(lines));
  }
});

test("in the editor, a note starting with an unclosed --- draws no galleries or floats, as Obsidian draws no pictures there", () => {
  assert.deepEqual(findImageRuns(divider), []);
  assert.deepEqual(findFloatablePictures(readNote(divider), 40, { sameLine: false }), []);
  // Closing it turns the rest back into the note's body.
  const fixed = ["---", "title: x", "---", ...divider.slice(2)];
  assert.deepEqual(findImageRuns(fixed).map((r) => [r.startLine, r.endLine]), [[4, 5]]);
  assert.deepEqual(findFloatablePictures(readNote(fixed), 40, { sameLine: false }).filter((f) => f.side === "right").map((f) => f.line), [7]);
});

test("image-like lines inside frontmatter are never galleries or floats", () => {
  assert.deepEqual(findImageRuns(imagey).map((r) => [r.startLine, r.endLine]), [[5, 6]]);
  assert.deepEqual(findFloatablePictures(readNote(["---", "![[a.jpg|pw:float=left]]", "---", "text"]), 40, null), []);
  // One line before the closing fence would still be frontmatter; one after is body.
  assert.deepEqual(findImageRuns(["---", "a: 1", "---", "![[a.jpg]]", "![[b.jpg]]"]).map((r) => r.startLine), [3]);
});

test("the note-off property counts only inside closed frontmatter", () => {
  assert.equal(isDisabledByFrontmatter(["---", "patchwork: false", "---"]), true);
  assert.equal(isDisabledByFrontmatter(["---", "patchwork: false"]), false);
  assert.equal(isDisabledByFrontmatter(["---", "a: 1", "---", "patchwork: false"]), false);
  assert.equal(isDisabledByFrontmatter(["text", "patchwork: false"]), false);
});

test("note gallery settings are read only from closed frontmatter", () => {
  assert.deepEqual(noteGalleryOverridesFromLines(["---", "patchwork-gap: 4", "---"]), { gap: 4 });
  assert.deepEqual(noteGalleryOverridesFromLines(["---", "patchwork-gap: 4"]), {});
  assert.deepEqual(noteGalleryOverridesFromLines(["---", "---", "patchwork-gap: 4"]), {});
});

test("insert position leaves closed frontmatter, and ignores an unclosed ---", () => {
  assert.deepEqual(safeInsertPosition(readNote(closed), { line: 1, ch: 3 }), { line: 2, ch: 3 });
  assert.deepEqual(safeInsertPosition(readNote(closed), { line: 2, ch: 0 }), { line: 2, ch: 3 });
  assert.deepEqual(safeInsertPosition(readNote(closed), { line: 3, ch: 0 }), { line: 3, ch: 0 });
  assert.deepEqual(safeInsertPosition(readNote(divider), { line: 1, ch: 5 }), { line: 1, ch: 5 });
});
