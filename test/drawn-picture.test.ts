import test from "node:test";
import assert from "node:assert/strict";
import { writtenPicture } from "../src/core/noteLines.ts";

/** Where each drawn picture of a collage is written, given the links of all that is drawn in it. */
const places = (lines: string[], drawn: string[]) => drawn.map((_, n) => writtenPicture(lines, 1, lines.length - 1, drawn, n));

test("each drawn picture of a collage is the one written in its place, several on a line included", () => {
  assert.deepEqual(places(["> [!collage]", "> ![[a.jpg]] ![[b.jpg|Cap|200]]", "> ![c](c.jpg)"], ["a.jpg", "b.jpg", "c.jpg"]),
    [{ line: 1, index: 0 }, { line: 1, index: 1 }, { line: 2, index: 0 }]);
});

test("a picture whose file is missing does not shift the ones after it", () => {
  const lines = ["> [!collage]", "> ![[missing.jpg]]", "> ![[a.jpg]] ![[gone.jpg]] ![[b.jpg]]"];
  assert.deepEqual(writtenPicture(lines, 1, 2, ["missing.jpg", "a.jpg", "gone.jpg", "b.jpg"], 1), { line: 2, index: 0 });
  assert.deepEqual(writtenPicture(lines, 1, 2, ["missing.jpg", "a.jpg", "gone.jpg", "b.jpg"], 3), { line: 2, index: 2 });
  // Also when nothing is drawn for the missing one.
  assert.deepEqual(writtenPicture(lines, 1, 2, ["a.jpg", "b.jpg"], 0), { line: 2, index: 0 });
  assert.deepEqual(writtenPicture(lines, 1, 2, ["a.jpg", "b.jpg"], 1), { line: 2, index: 2 });
});

test("videos, notes and pictures Patchwork does not count are drawn, but do not shift the pictures", () => {
  const lines = ["> [!collage]", "> ![[clip.mp4]]", "> ![w](https://x.test/photo)", "> ![[Note]]", "> ![[a.jpg]]"];
  const drawn = ["clip.mp4", "https://x.test/photo", "Note", "a.jpg"];
  assert.deepEqual(writtenPicture(lines, 1, 4, drawn, 3), { line: 4, index: 0 });
  assert.equal(writtenPicture(lines, 1, 4, drawn, 0), null);
  assert.equal(writtenPicture(lines, 1, 4, drawn, 1), null);
  assert.equal(writtenPicture(lines, 1, 4, drawn, 4), null);
});

test("a picture written but not drawn (in code or a comment) does not shift the ones after it", () => {
  const lines = ["> [!collage]", "> `![[code.jpg]]`", "> %%![[note.jpg]]%%", "> ![[a.jpg]]"];
  assert.deepEqual(writtenPicture(lines, 1, 3, ["a.jpg"], 0), { line: 3, index: 0 });
});

test("the same picture written twice is told apart by its order", () => {
  const lines = ["> [!collage]", "> ![[a.jpg]] ![[b.jpg]]", "> ![[a.jpg]]"];
  assert.deepEqual(places(lines, ["a.jpg", "b.jpg", "a.jpg"]), [{ line: 1, index: 0 }, { line: 1, index: 1 }, { line: 2, index: 0 }]);
});

test("the same picture drawn fewer times than it is written is not guessed at", () => {
  const lines = ["> [!collage]", "> %%![[a.jpg]]%%", "> ![[a.jpg]]", "> ![[b.jpg]]"];
  assert.deepEqual(places(lines, ["a.jpg", "b.jpg"]), [null, { line: 3, index: 0 }]);
});

test("a link is matched however the page spells it", () => {
  const lines = ["> [!collage]", "> ![](my%20pic.jpg)", "> ![](<https://x.test/Café x.png>)", "> ![[c.jpg#invert]]"];
  assert.deepEqual(places(lines, ["my pic.jpg", "https://x.test/Caf%C3%A9%20x.png", "c.jpg#invert"]),
    [{ line: 1, index: 0 }, { line: 2, index: 0 }, { line: 3, index: 0 }]);
});

test("a picture whose address the page changed goes by its number, when as many are drawn as written", () => {
  const lines = ["> [!collage]", "> ![[a.jpg]]", "> ![](file:///pics/b.png)"];
  assert.deepEqual(writtenPicture(lines, 1, 2, ["a.jpg", "app://id/pics/b.png"], 1), { line: 2, index: 0 });
  assert.deepEqual(writtenPicture(lines, 1, 2, ["clip.mp4", "a.jpg", "app://id/pics/b.png"], 2), { line: 2, index: 0 });
  assert.equal(writtenPicture(lines, 1, 2, ["app://id/pics/b.png"], 0), null);
});

test("only the block's own lines are looked at", () => {
  const lines = ["![[a.jpg]]", "> ![[a.jpg]]", "> ![[b.jpg]]", "![[b.jpg]]"];
  assert.deepEqual(writtenPicture(lines, 1, 2, ["a.jpg", "b.jpg"], 1), { line: 2, index: 0 });
  assert.deepEqual(writtenPicture(lines, 1, 2, ["a.jpg", "b.jpg"], 0), { line: 1, index: 0 });
});
