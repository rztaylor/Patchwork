import test from "node:test";
import assert from "node:assert/strict";
import { findFloatablePictures } from "../src/core/float.ts";
import { findFloatWraps } from "../src/core/floatWrap.ts";
import { readNote } from "./read-note.ts";

const PIC = "![[a.jpg|pw:float=left,30]]";
const wraps = (lines: string[]) => {
  const index = readNote(lines);
  return findFloatWraps(index, findFloatablePictures(index, 40, { sameLine: true }));
};
/** The line where the wrap of a picture on the first line ends, with `after` as the lines from the third on. */
const endOf = (...after: string[]) => wraps([PIC, "Beside.", ...after])[0].end;

test("a wrap runs over paragraphs and blank lines to the end of the note", () => {
  assert.deepEqual(wraps(["Before.", "", PIC, "One.", "", "Two."]), [{ line: 2, end: 6, alone: true, lists: [] }]);
});

test("a note without floated pictures has no wraps", () => {
  assert.deepEqual(wraps(["![[a.jpg]]", "", "![[b.jpg|pw:center]]", "Text."]), []);
});

test("a wrap ends at a heading, divider, code, maths, quote, callout and table", () => {
  for (const line of ["## Next", "#", "---", "***", "* * *", "___", "```js", "~~~", "$$", "$$x$$", "> Quote", "> [!note]", "> [!collage]", ">"]) {
    assert.equal(endOf("", line, "More."), 3, line);
  }
  assert.equal(endOf("", "| a | b |", "| --- | --- |", "| 1 | 2 |"), 3);
  assert.equal(endOf("", "a | b", "--- | ---"), 3);
});

test("text that only looks like a block does not end a wrap", () => {
  for (const line of ["#tag and text", "a | b", "2 > 1", "-- a dash", "$5 and $6", "`![[b.jpg]]`", "<https://example.com>", "<u>Underlined</u> words", "~~struck~~"]) {
    assert.equal(endOf("", line, "More."), 5, line);
  }
});

test("a wrap ends where an underlined heading's text begins", () => {
  assert.equal(endOf("", "A title", "==="), 3);
  assert.equal(endOf("", "A title", "over two lines", "---"), 3);
  // A line of spaces is blank: the divider under it is not an underline.
  assert.equal(endOf("Text.", "  ", "---"), 4);
  // In the picture's own paragraph there is no text line to go back to but the first after the picture.
  assert.equal(endOf("==="), 1);
});

test("a wrap ends at any other picture or embed, floated or not, and at a gallery", () => {
  assert.equal(endOf("", "![[b.jpg]]"), 3);
  assert.equal(endOf("", "![b](b.jpg)"), 3);
  assert.equal(endOf("", "Text with ![[b.jpg]] in it"), 3);
  assert.equal(endOf("", "![[Another note]]"), 3);
  assert.equal(endOf("", "![[b.jpg]]", "![[c.jpg]]"), 3);
  assert.deepEqual(wraps([PIC, "One.", "", "![[b.jpg|pw:float=right]]", "Two."]).map((w) => [w.line, w.end]), [[0, 3], [3, 5]]);
});

test("a wrap ends at a block of HTML", () => {
  assert.equal(endOf("", "<div class=\"x\">", "</div>"), 3);
  assert.equal(endOf("", "<!-- note -->"), 3);
  assert.equal(endOf("", "<iframe src=\"x\"></iframe>"), 3);
});

test("lists wrap: their lines are named, with their continuation lines, and pictures in them do not end the wrap", () => {
  const w = wraps([PIC, "- One", "  more", "- Two", "  - Three", "", "1. Four", "", "Text."]);
  assert.deepEqual(w, [{ line: 0, end: 9, alone: true, lists: [1, 2, 3, 4, 6] }]);
  assert.equal(endOf("", "- ![[b.jpg]]", "", "Text."), 6);
});

test("what is in a list moves over with it, and nothing in it ends the wrap", () => {
  const { end, lists } = wraps([PIC, "- One", "straight on", "- Two", "  > Quote", "  ## Heading", "  $$x$$", "", "Text."])[0];
  assert.deepEqual({ end, lists }, { end: 9, lists: [1, 2, 3, 4, 5, 6] });
  // Code in an item too, with lines at the margin and blank ones in it, or on the marker's own line.
  assert.deepEqual(wraps([PIC, "- One", "  ```js", "code", "", "  ```", "- Two", "", "Text."])[0], { line: 0, end: 9, alone: true, lists: [1, 2, 3, 4, 5, 6] });
  assert.deepEqual(wraps([PIC, "- ```js", "  code", "  ```", "", "Text."])[0].lists, [1, 2, 3]);
  assert.deepEqual(wraps([PIC, "- One", "", "      code", "", "Text."])[0].lists, [1, 3]);
  // Code whose fence starts at the margin is not in the list.
  assert.equal(endOf("- One", "```js", "code", "```"), 3);
  assert.equal(endOf("- One", "", "```js", "code", "```"), 4);
  assert.equal(endOf("- One", "  ```", "  code", "  ```", "Text.", "", "    code"), 8);
  // After a list, a line of dashes is a divider, not the underline of what is above it.
  assert.equal(endOf("", "- One", "---"), 4);
});

test("a line of pipes ends a wrap only where it starts a table", () => {
  assert.equal(endOf("", "| not a table", "More."), 5);
  assert.equal(endOf("", "| a | b |", "", "| --- | --- |"), 6);
});

test("indented code ends a wrap, but not an indented line of a list", () => {
  assert.equal(endOf("", "    code"), 3);
  assert.equal(endOf("", "\tcode"), 3);
  // Straight after the picture, with no list before it.
  assert.equal(wraps([PIC, "", "    code"])[0].end, 2);
  assert.equal(endOf("", "- One", "", "    still the list"), 6);
  // Without a blank line before it, an indented line belongs to its paragraph.
  assert.equal(endOf("    not code"), 3);
});

test("alone: the picture's line holds nothing else", () => {
  assert.equal(wraps([PIC + "  "])[0].alone, true);
  assert.equal(wraps([PIC + " and text"])[0].alone, false);
  assert.equal(wraps(["Text " + PIC])[0].alone, false);
});

test("two floated pictures on one line make one wrap", () => {
  assert.deepEqual(wraps([`${PIC} ![[b.jpg|pw:float=right]]`, "Text."]), [{ line: 0, end: 2, alone: true, lists: [] }]);
});

test("a floated picture on a line with one that is not floated is not alone", () => {
  assert.equal(wraps([`${PIC} ![[b.jpg]]`, "Text."])[0].alone, false);
});
