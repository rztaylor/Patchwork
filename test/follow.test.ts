import { test } from "node:test";
import assert from "node:assert/strict";
import { followBlock } from "../src/core/block.ts";
import { readNote } from "./read-note.ts";

const mine = "> [!collage-2a|pw:gap=17]\n> ![[baboon.jpg]]\n> ![[buffalo.jpg]]";
const other = "> [!collage-2a]\n> ![[zebra.jpg]]\n> ![[river.jpg]]";
const before = `Top.\n\n${mine}\n\nEnd.`;

test("follows its collage when a text diff leaves the position on a collage added above", () => {
  const after = `Top.\n\n${other}\n\n${mine}\n\nEnd.`;
  const pos = before.indexOf(mine);
  assert.equal(followBlock(readNote(before), pos, readNote(after), pos), after.indexOf(mine));
});

test("stays put when only the header changed", () => {
  const after = before.replace("gap=17", "gap=21");
  const pos = before.indexOf(mine);
  assert.equal(followBlock(readNote(before), pos, readNote(after), pos), pos);
});

test("stays put when the block's own images changed", () => {
  const after = before.replace("baboon", "lion");
  const pos = before.indexOf(mine);
  assert.equal(followBlock(readNote(before), pos, readNote(after), pos), pos);
});

test("follows a gallery too", () => {
  const run = "![[a.jpg]]\n![[b.jpg]]";
  const b = `Top.\n\n${run}\n`;
  const a = `Top.\n\n![[c.jpg]]\n![[d.jpg]]\n\n${run}\n`;
  const pos = b.indexOf(run);
  assert.equal(followBlock(readNote(b), pos, readNote(a), pos), a.indexOf(run));
});

test("follows its collage when its header changed and a text diff leaves the position elsewhere", () => {
  const after = `Top.\n\n${other}\n\n${mine.replace("gap=17", "gap=21")}\n\nEnd.`;
  const pos = before.indexOf(mine);
  assert.equal(followBlock(readNote(before), pos, readNote(after), pos), after.indexOf("> [!collage-2a|pw:gap=21]"));
});

test("follows a gallery of pictures sharing a line only with same-line galleries on", () => {
  const run = "![[a.jpg]] ![[b.jpg]]";
  const after = `Top.\n\n${run}`;
  assert.equal(followBlock(readNote(run), 0, readNote(after), 0), 0); // not a gallery: the mapping stands
  assert.equal(followBlock(readNote(run), 0, readNote(after), 0, true), after.indexOf(run));
});

test("of two collages with the same images, keeps the one whose header matches, even when the other is nearer", () => {
  const twin = "> [!collage-2a]\n> ![[baboon.jpg]]\n> ![[buffalo.jpg]]"; // same images, plain header
  const added = "> [!collage-3a]\n> ![[x.jpg]]\n> ![[y.jpg]]\n> ![[z.jpg]]";
  const was = `${twin}\n\n${mine}`;
  const now = `${twin}\n\n${added}\n\n${mine}`;
  const pos = was.indexOf(mine);
  // The text diff leaves pos on the added collage (line 4): the twin starts 4 lines away, ours 5.
  assert.equal(followBlock(readNote(was), pos, readNote(now), pos), now.indexOf(mine));
});

test("of two identical collages at the same distance, takes the upper one", () => {
  const now = `${mine}\n\n${other}\n\n${mine}`;
  const mapped = now.indexOf(other); // line 4; the copies start on lines 0 and 8
  assert.equal(followBlock(readNote(mine), 0, readNote(now), mapped), 0);
});

test("of two identical collages, takes the nearer one, above or below", () => {
  const below = `${mine}\n\n${other}\n\n${mine}`; // copies on lines 0 and 8, other on 4 to 6
  const line6 = below.indexOf(other) + other.lastIndexOf("\n") + 1;
  assert.equal(followBlock(readNote(mine), 0, readNote(below), line6), below.lastIndexOf(mine));
  const filler = "> [!collage]\n> ![[q.jpg]]\n> ![[r.jpg]]\n> ![[s.jpg]]";
  const above = `${mine}\n\n${filler}\n\n${mine}`; // copies on lines 0 and 9, filler on 4 to 7
  assert.equal(followBlock(readNote(mine), 0, readNote(above), above.indexOf(filler)), 0);
});

test("keeps the mapped position when there was no block, the block had no images, or its images are gone", () => {
  const text = "Just text.\n\nMore text.";
  assert.equal(followBlock(readNote(text), 0, readNote(`Top.\n\n${text}`), 3), 3);
  // A collage with only its header is not looked for elsewhere.
  assert.equal(followBlock(readNote("> [!collage]"), 0, readNote("Top.\n\n> [!collage]"), 0), 0);
  const after = `Top.\n\n${other}\n\nEnd.`;
  assert.equal(followBlock(readNote(before), before.indexOf(mine), readNote(after), 7), 7);
});
