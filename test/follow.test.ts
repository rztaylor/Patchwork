import { test } from "node:test";
import assert from "node:assert/strict";
import { followBlock } from "../src/core/block.ts";

const mine = "> [!collage-2a|pw:gap=17]\n> ![[baboon.jpg]]\n> ![[buffalo.jpg]]";
const other = "> [!collage-2a]\n> ![[zebra.jpg]]\n> ![[river.jpg]]";
const before = `Top.\n\n${mine}\n\nEnd.`;

test("follows its collage when a text diff leaves the position on a collage added above", () => {
  const after = `Top.\n\n${other}\n\n${mine}\n\nEnd.`;
  const pos = before.indexOf(mine);
  assert.equal(followBlock(before, pos, after, pos), after.indexOf(mine));
});

test("stays put when only the header changed", () => {
  const after = before.replace("gap=17", "gap=21");
  const pos = before.indexOf(mine);
  assert.equal(followBlock(before, pos, after, pos), pos);
});

test("stays put when the block's own images changed", () => {
  const after = before.replace("baboon", "lion");
  const pos = before.indexOf(mine);
  assert.equal(followBlock(before, pos, after, pos), pos);
});

test("follows a gallery too", () => {
  const run = "![[a.jpg]]\n![[b.jpg]]";
  const b = `Top.\n\n${run}\n`;
  const a = `Top.\n\n![[c.jpg]]\n![[d.jpg]]\n\n${run}\n`;
  const pos = b.indexOf(run);
  assert.equal(followBlock(b, pos, a, pos), a.indexOf(run));
});
