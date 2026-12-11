import test from "node:test";
import assert from "node:assert/strict";
import { canDragPicture, dropPicture, dropSlots } from "../src/core/regroup.ts";

const ON = { sameLine: true };
const note = (text: string) => text.split("\n");
const drop = (text: string, line: number, to: number, g: { sameLine: boolean } | null = ON) =>
  dropPicture(note(text), { line, index: 0 }, g, to)?.lines.join("\n") ?? null;

const T = "Intro.\n\n![[x.jpg]]\n\nFirst.\nSecond.\n\n# Heading\nBody.\n\nEnd.";

test("drop slots: between blocks and before headings, none next to the picture", () => {
  // Blocks start at 0 (Intro), 4 (First), 7 (Heading), 10 (End); the end is 11. Line 2 is the picture.
  assert.deepEqual(dropSlots(note(T), { line: 2, index: 0 }, ON), [0, 7, 10, 11]);
  // A heading inside a paragraph is a slot too.
  assert.deepEqual(dropSlots(note("![[x.jpg]]\n\nText.\n## Sub\nMore."), { line: 0, index: 0 }, ON), [3, 5]);
});

test("drop slots: none inside a code block, and the end stays before trailing blank lines", () => {
  const t = "![[x.jpg]]\n\n```\n# not a heading\n\nstill code\n```\n\nEnd.\n";
  assert.deepEqual(dropSlots(note(t), { line: 0, index: 0 }, ON), [8, 9]);
  assert.equal(drop(t, 0, 9), "```\n# not a heading\n\nstill code\n```\n\nEnd.\n\n![[x.jpg]]\n");
});

test("drop: moves only the picture's line, with a blank line on each side", () => {
  assert.equal(drop(T, 2, 0), "![[x.jpg]]\n\nIntro.\n\nFirst.\nSecond.\n\n# Heading\nBody.\n\nEnd.");
  assert.equal(drop(T, 2, 7), "Intro.\n\nFirst.\nSecond.\n\n![[x.jpg]]\n\n# Heading\nBody.\n\nEnd.");
  assert.equal(drop(T, 2, 11), "Intro.\n\nFirst.\nSecond.\n\n# Heading\nBody.\n\nEnd.\n\n![[x.jpg]]");
  // Before a heading that has no blank line above it.
  assert.equal(drop("![[x.jpg]]\n\nText.\n## Sub\nMore.", 0, 3), "Text.\n\n![[x.jpg]]\n\n## Sub\nMore.");
  // The line after the drop is where the picture is now.
  assert.equal(dropPicture(note(T), { line: 2, index: 0 }, ON, 7)?.line, 5);
});

test("drop: keeps the picture's whole line, caption and parameters included", () => {
  const t = "![[x.jpg|pw:float=right,40|A caption]]\n\nText.";
  assert.equal(drop(t, 0, 3), "Text.\n\n![[x.jpg|pw:float=right,40|A caption]]");
});

test("drop: the lines left behind never become one gallery", () => {
  const t = "![[a.jpg]]\n![[x.jpg]]\n![[b.jpg]]\n\nText.";
  // x is in a gallery, so it is not a single picture: nothing to drag here (PAT-151).
  assert.deepEqual(dropSlots(note(t), { line: 1, index: 0 }, ON), []);
  // With galleries off it is a single picture, and a and b need no blank line between them.
  assert.equal(drop(t, 1, 5, null), "![[a.jpg]]\n![[b.jpg]]\n\nText.\n\n![[x.jpg]]");
  // Dropped above a gallery, it joins nothing.
  assert.equal(drop("Text.\n\n![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg]]", 5, 0), "![[x.jpg]]\n\nText.\n\n![[a.jpg]]\n![[b.jpg]]");
});

test("drop: passes a gallery and never joins it", () => {
  const t = "![[x.jpg]]\n\n![[a.jpg]]\n![[b.jpg]]\n\nText.";
  assert.deepEqual(dropSlots(note(t), { line: 0, index: 0 }, ON), [5, 6]);
  assert.equal(drop(t, 0, 5), "![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg]]\n\nText.");
});

test("drop: a slot not offered changes nothing", () => {
  assert.equal(drop(T, 2, 2), null);
  assert.equal(drop(T, 2, 4), null);
  assert.equal(drop(T, 2, 5), null); // inside a paragraph
});

test("can drag: only a picture alone on its line, outside lists, quotes, code and the properties", () => {
  const can = (text: string, line: number, g: { sameLine: boolean } | null = ON) => canDragPicture(note(text), { line, index: 0 }, g);
  assert.equal(can("![[x.jpg]]\n\nText.", 0), true);
  assert.equal(can("Text ![[x.jpg]] more.\n\nText.", 0), false);
  assert.equal(can("- ![[x.jpg]]\n\nText.", 0), false);
  assert.equal(can("1. ![[x.jpg]]\n\nText.", 0), false);
  assert.equal(can("> ![[x.jpg]]\n\nText.", 0), false);
  assert.equal(can("> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]", 1), false);
  assert.equal(can("```\n![[x.jpg]]\n```", 1), false);
  assert.equal(can("---\ncover: ![[x.jpg]]\n---\nText.", 1), false);
  assert.equal(can("![[a.jpg]]\n![[b.jpg]]", 0), false);
  assert.equal(can("![[a.jpg]]\n![[b.jpg]]", 0, null), true);
});

test("drop: under the frontmatter, the first slot is the body's first block", () => {
  const t = "---\na: 1\n---\nText.\n\n![[x.jpg]]";
  assert.deepEqual(dropSlots(note(t), { line: 5, index: 0 }, ON), [3]);
  assert.equal(drop(t, 5, 3), "---\na: 1\n---\n\n![[x.jpg]]\n\nText.");
});
