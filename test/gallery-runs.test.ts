import test from "node:test";
import assert from "node:assert/strict";
import { parseImageLine } from "../src/core/embed.ts";
import { findImageRuns, groupRuns } from "../src/core/galleryRuns.ts";

test("findImageRuns: groups consecutive lines, blank line splits", () => {
  const lines = ["![[a.jpg]]", "![[b.jpg]]", "", "![[c.jpg]]", "![[d.jpg]]", "![[e.jpg]]"];
  const runs = findImageRuns(lines);
  assert.equal(runs.length, 2);
  assert.deepEqual([runs[0].startLine, runs[0].endLine, runs[0].embeds.length], [0, 1, 2]);
  assert.deepEqual([runs[1].startLine, runs[1].endLine, runs[1].embeds.length], [3, 5, 3]);
});

test("findImageRuns: lone image and image-after-blank are not runs", () => {
  assert.equal(findImageRuns(["![[a.jpg]]"]).length, 0);
  assert.equal(findImageRuns(["![[a.jpg]]", "", "![[b.jpg]]"]).length, 0);
});

test("findImageRuns: text anywhere in the paragraph disqualifies the whole paragraph", () => {
  assert.equal(findImageRuns(["text", "![[a.jpg]]", "![[b.jpg]]"]).length, 0);
  assert.equal(findImageRuns(["![[a.jpg]]", "![[b.jpg]]", "text after"]).length, 0);
  assert.equal(findImageRuns(["![[a.jpg]]", "text", "![[b.jpg]]"]).length, 0);
});

test("findImageRuns: a heading, list item, quote or rule ends the paragraph", () => {
  assert.equal(findImageRuns(["## Title", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["- item", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["> quote", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["intro", "", "---", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
});

test("findImageRuns: pw:solo is excluded and splits the run", () => {
  const runs = findImageRuns(["![[a.jpg]]", "![[b.jpg|pw:solo]]", "![[c.jpg]]", "![[d.jpg]]"]);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].startLine, 2);
});

test("findImageRuns: skips frontmatter and code fences", () => {
  const lines = ["---", "x: 1", "---", "```", "![[a.jpg]]", "![[b.jpg]]", "```", "![[c.jpg]]", "![[d.jpg]]"];
  const runs = findImageRuns(lines);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].startLine, 7);
});

test("findImageRuns: same-line mode counts embeds on one line", () => {
  assert.equal(findImageRuns(["![[a.jpg]] ![[b.jpg]]"], false).length, 0);
  assert.equal(findImageRuns(["![[a.jpg]] ![[b.jpg]]"], true).length, 1);
});

test("groupRuns: runs of two or more, solo splits and is excluded", () => {
  assert.deepEqual(groupRuns([false, false, false]), [[0, 2]]);
  assert.deepEqual(groupRuns([false]), []);
  assert.deepEqual(groupRuns([false, true, false, false]), [[2, 3]]);
  assert.deepEqual(groupRuns([false, false, true, false, false, false]), [[0, 1], [3, 5]]);
  assert.deepEqual(groupRuns([true, true]), []);
  assert.deepEqual(groupRuns([]), []);
});

test("findImageRuns: reports plain stacked lines (solo and leftovers) for spacing", () => {
  const lines = ["![[a.jpg]]", "![[b.jpg|pw:solo]]", "![[c.jpg]]", "![[d.jpg]]", "![[e.jpg|pw:solo]]", "![[f.jpg|pw:solo]]"];
  const stacked: number[] = [];
  const runs = findImageRuns(lines, false, stacked);
  assert.deepEqual(runs.map((r) => [r.startLine, r.endLine]), [[2, 3]]);
  assert.deepEqual(stacked, [1, 5]); // b follows plain a; f follows plain e; the run (c, d) is a gallery, so no extra spacing
});

test("findImageRuns: a single image or blank-separated images are not stacked", () => {
  const stacked: number[] = [];
  findImageRuns(["![[a.jpg]]", "", "![[b.jpg]]"], false, stacked);
  assert.deepEqual(stacked, []);
});

test("a shorter fence inside a longer one does not end the code block", () => {
  assert.equal(findImageRuns(["````", "```", "![[a.jpg]]", "![[b.jpg]]", "```", "````"]).length, 0);
  assert.equal(findImageRuns(["~~~", "```", "~~~", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
});

test("a closing fence may have trailing spaces; one with text after it does not close", () => {
  assert.deepEqual(findImageRuns(["```", "code", "```   ", "![[a.jpg]]", "![[b.jpg]]"]).map((r) => r.startLine), [3]);
  assert.deepEqual(findImageRuns(["```", "code", "``` js", "![[a.jpg]]", "![[b.jpg]]"]), []);
});

test("findImageRuns: a paragraph of pictures that all stand alone gets no extra spacing, as in Reading view (PAT-123)", () => {
  const stacked: number[] = [];
  findImageRuns(["![[a.jpg|pw:solo]]", "![[b.jpg|pw:solo]]"], false, stacked);
  assert.deepEqual(stacked, []);
  findImageRuns(["![[a.jpg|pw:float=left]]", "![[b.jpg|pw:solo]]", "![[c.jpg|pw:center]]"], false, stacked);
  assert.deepEqual(stacked, []);
  // With a gallery in the same paragraph, the pictures beside it are spaced like it.
  findImageRuns(["![[a.jpg|pw:solo]]", "![[b.jpg|pw:solo]]", "![[c.jpg]]", "![[d.jpg]]"], false, stacked);
  assert.deepEqual(stacked, [1]);
});

test("pictures sharing a line count only with same-line on", () => {
  assert.equal(parseImageLine("![[a.jpg]] ![[b.jpg]]"), null);
  assert.deepEqual(findImageRuns(["![[a.jpg]] ![[b.jpg]]"]), []);
  assert.equal(findImageRuns(["![[a.jpg]] ![[b.jpg]]"], true).length, 1);
});

test("findImageRuns: a line of spaces ends a paragraph like a blank line", () => {
  const runs = findImageRuns(["![[a.jpg]]", "![[b.jpg]]", "   ", "![[c.jpg]]", "![[d.jpg]]"]);
  assert.deepEqual(runs.map((r) => [r.startLine, r.endLine]), [[0, 1], [3, 4]]);
});

test("findImageRuns: pictures in indented code or the properties are never a gallery (PAT-222)", () => {
  assert.deepEqual(findImageRuns(["Text", "", "    ![[a.jpg]]", "    ![[b.jpg]]", "", "after"]), []);
  assert.deepEqual(findImageRuns(["", "\t![[a.jpg]]", "\t![[b.jpg]]"]), []);
  assert.deepEqual(findImageRuns(["    ![[a.jpg]] ![[b.jpg]]"], true), []);
  // A first line of `---` never closed: the editor shows the whole note as properties.
  assert.deepEqual(findImageRuns(["---", "![[a.jpg]]", "![[b.jpg]]"]), []);
  // Straight under a heading or a code block it is code without a blank line; under a rule Live Preview draws the pictures.
  assert.deepEqual(findImageRuns(["# H", "    ![[a.jpg]]", "    ![[b.jpg]]"]), []);
  assert.equal(findImageRuns(["***", "    ![[a.jpg]]", "    ![[b.jpg]]"]).length, 1);
  assert.deepEqual(findImageRuns(["```", "```", "    ![[a.jpg]]", "    ![[b.jpg]]"]), []);
  // No plain stacked pictures are reported from code either.
  const stacked: number[] = [];
  findImageRuns(["    ![[a.jpg]]", "    ![[b.jpg]]", "    ![[c.jpg]]"], false, stacked);
  assert.deepEqual(stacked, []);
});

test("findImageRuns: a real gallery next to indented code is still found (PAT-222)", () => {
  const runs = findImageRuns(["    ![[a.jpg]]", "    ![[b.jpg]]", "![[c.jpg]]", "![[d.jpg]]"]);
  assert.deepEqual(runs.map((r) => [r.startLine, r.endLine]), [[2, 3]]);
  // A little indentation is not code, and a line that far in straight after text continues its paragraph.
  assert.equal(findImageRuns(["Text", "", "  ![[a.jpg]]", "   ![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["![[a.jpg]]", "    ![[b.jpg]]"]).length, 1);
});

test("findImageRuns: pictures indented under a list item are never a gallery (PAT-222)", () => {
  assert.deepEqual(findImageRuns(["- item", "  ![[a.jpg]]", "  ![[b.jpg]]"]), []);
  assert.deepEqual(findImageRuns(["1. item", "    ![[a.jpg]]", "    ![[b.jpg]]"]), []);
  // Also after a blank line: still the item's content.
  assert.deepEqual(findImageRuns(["- item", "", "  ![[a.jpg]]", "  ![[b.jpg]]", "", "\t![[c.jpg]]", "\t![[d.jpg]]"]), []);
  // Nor are unindented pictures that go on with a paragraph of the item's own text.
  assert.deepEqual(findImageRuns(["- item", "  text", "![[a.jpg]]", "![[b.jpg]]"]), []);
  assert.deepEqual(findImageRuns(["- item", "  ![[a.jpg]]", "![[b.jpg]]", "![[c.jpg]]"]), []);
  // Straight after the item's first line, Live Preview draws them on their own.
  assert.equal(findImageRuns(["- item", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["- item", "\t- nested", "![[a.jpg]]", "![[b.jpg]]"]).length, 1);
  assert.equal(findImageRuns(["- item", "![[a.jpg]]", "![[b.jpg]]", "\t- nested"]).length, 1);
  // Nor after the item's own code block, but an unindented line ends the list.
  assert.deepEqual(findImageRuns(["- item", "  ```", "  x", "  ```", "  ![[a.jpg]]", "  ![[b.jpg]]"]), []);
  assert.equal(findImageRuns(["- item", "more", "", "  ![[a.jpg]]", "  ![[b.jpg]]"]).length, 1);
  // Not as far in as the item's text, after a blank line, they are outside the list.
  assert.equal(findImageRuns(["1. item", "", "  ![[a.jpg]]", "  ![[b.jpg]]"]).length, 1);
  // A rule written with spaces starts no list.
  for (const rule of ["* * *", "- - -", "_ _ _"]) assert.equal(findImageRuns([rule, "", "  ![[a.jpg]]", "  ![[b.jpg]]"]).length, 1, rule);
  // Once an unindented line ends the list, pictures are a gallery again.
  const runs = findImageRuns(["- item", "  ![[a.jpg]]", "", "Text", "", "![[c.jpg]]", "![[d.jpg]]"]);
  assert.deepEqual(runs.map((r) => [r.startLine, r.endLine]), [[5, 6]]);
});

test("findImageRuns: pictures below a list item that starts with code, or below a deeply indented quote line (PAT-222)", () => {
  const runs = (text: string) => findImageRuns(`${text}\n![[a.jpg]]\n![[b.jpg]]`.split("\n"), true).length;
  assert.equal(runs("1. ```bash\n   npm install\n   ```\n\nText\n"), 1);
  // A task box, any character in it, and a closing line at the marker's own indentation.
  assert.equal(runs("- [ ] ```bash\n  npm i\n  ```\n\nText\n"), 1);
  assert.equal(runs("- [x] ```\n  npm i\n  ```\n- [ ] next\n"), 1);
  assert.equal(runs("1. ```bash\nnpm i\n```\n\nText\n"), 1);
  // Two markers: no code block opens, so the closing line opens one.
  assert.equal(runs("- - ```\n    x\n\nText\n"), 1);
  assert.equal(runs("- - ```\n    x\n    ```\n\nText\n"), 0);
  assert.equal(runs("- ```npm i```\n"), 1);
  assert.equal(runs("1. ```bash\n   npm install"), 0);
  assert.equal(findImageRuns(["- ", "  ![[a.jpg]]", "  ![[b.jpg]]"], true).length, 0);
});
