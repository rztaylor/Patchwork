import test from "node:test";
import assert from "node:assert/strict";
import { canDragPicture, dropPicture, dropTargets, type DropTarget } from "../src/core/regroup.ts";

const ON = { sameLine: true };
const note = (text: string) => text.split("\n");
type G = { sameLine: boolean } | null;
const drop = (text: string, line: number, to: number, g: G = ON) =>
  dropPicture(note(text), { line, index: 0 }, g, { kind: "line", line: to })?.lines.join("\n") ?? null;
const dropSlots = (lines: string[], at: { line: number; index: number }, g: G) =>
  dropTargets(lines, at, g).filter((t) => t.kind === "line").map((t) => t.line);
const gaps = (text: string, line: number, index = 0, g: G = ON) =>
  dropTargets(note(text), { line, index }, g).filter((t): t is Extract<DropTarget, { kind: "gap" }> => t.kind === "gap").map((t) => `${t.line}:${t.gap}`);
const into = (text: string, at: [number, number], run: number, gap: number, g: G = ON) =>
  dropPicture(note(text), { line: at[0], index: at[1] }, g, { kind: "gap", line: run, gap })?.lines.join("\n") ?? null;
const out = (text: string, at: [number, number], to: number, g: G = ON) =>
  dropPicture(note(text), { line: at[0], index: at[1] }, g, { kind: "line", line: to })?.lines.join("\n") ?? null;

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
  assert.equal(dropPicture(note(T), { line: 2, index: 0 }, ON, { kind: "line", line: 7 })?.line, 5);
});

test("drop: keeps the picture's whole line, caption and parameters included", () => {
  const t = "![[x.jpg|pw:float=right,40|A caption]]\n\nText.";
  assert.equal(drop(t, 0, 3), "Text.\n\n![[x.jpg|pw:float=right,40|A caption]]");
});

test("drop: the lines left behind never become one gallery", () => {
  const t = "![[a.jpg]]\n![[x.jpg]]\n![[b.jpg]]\n\nText.";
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
  // A gallery picture can be dragged too (PAT-151); with galleries off it is a single picture.
  assert.equal(can("![[a.jpg]]\n![[b.jpg]]", 0), true);
  assert.equal(can("![[a.jpg]]\n![[b.jpg]]", 0, null), true);
  assert.equal(can("Text.\n![[a.jpg]]", 1, null), true);
});

test("drop: under the frontmatter, the first slot is the body's first block", () => {
  const t = "---\na: 1\n---\nText.\n\n![[x.jpg]]";
  assert.deepEqual(dropSlots(note(t), { line: 5, index: 0 }, ON), [3]);
  assert.equal(drop(t, 5, 3), "---\na: 1\n---\n\n![[x.jpg]]\n\nText.");
});

const G3 = "Intro.\n\n![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n\n![[x.jpg]]\n\nEnd.";

test("gallery gaps: a single picture can go into every gap of a gallery", () => {
  assert.deepEqual(gaps(G3, 6), ["2:0", "2:1", "2:2", "2:3"]);
  assert.equal(into(G3, [6, 0], 2, 0), "Intro.\n\n![[x.jpg]]\n![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n\nEnd.");
  assert.equal(into(G3, [6, 0], 2, 1), "Intro.\n\n![[a.jpg]]\n![[x.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n\nEnd.");
  assert.equal(into(G3, [6, 0], 2, 3), "Intro.\n\n![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n![[x.jpg]]\n\nEnd.");
  // The line it lands on, for the cursor.
  assert.equal(dropPicture(note(G3), { line: 6, index: 0 }, ON, { kind: "gap", line: 2, gap: 1 })?.line, 3);
});

test("gallery gaps: a single picture above a gallery joins it, leaving no blank line behind", () => {
  const t = "![[x.jpg]]\n\n![[a.jpg]]\n![[b.jpg]]";
  assert.equal(into(t, [0, 0], 2, 1), "![[a.jpg]]\n![[x.jpg]]\n![[b.jpg]]");
  assert.equal(into(t, [0, 0], 2, 0), "![[x.jpg]]\n![[a.jpg]]\n![[b.jpg]]");
});

test("gallery gaps: between two pictures sharing a line, the picture goes on that line", () => {
  const t = "![[a.jpg]] ![[b.jpg]]\n![[c.jpg]]\n\n![[x.jpg|A caption]]";
  assert.equal(into(t, [3, 0], 0, 1), "![[a.jpg]] ![[x.jpg|A caption]] ![[b.jpg]]\n![[c.jpg]]");
  // At a line break, it gets a line of its own.
  assert.equal(into(t, [3, 0], 0, 2), "![[a.jpg]] ![[b.jpg]]\n![[x.jpg|A caption]]\n![[c.jpg]]");
});

test("gallery gaps: none for a picture that stands alone, or with galleries off", () => {
  assert.deepEqual(gaps("![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg|pw:float=left,40]]", 3), []);
  assert.deepEqual(gaps("![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg|pw:center]]", 3), []);
  assert.deepEqual(gaps("![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg]]", 3, 0, null), []);
});

test("gallery picture: moves to another gap of its own gallery, never next to itself", () => {
  const t = "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]";
  // b is picture 1: gaps 1 and 2 are either side of it.
  assert.deepEqual(gaps(t, 1), ["0:0", "0:3"]);
  assert.equal(into(t, [1, 0], 0, 0), "![[b.jpg]]\n![[a.jpg]]\n![[c.jpg]]");
  assert.equal(into(t, [1, 0], 0, 3), "![[a.jpg]]\n![[c.jpg]]\n![[b.jpg]]");
  // Sharing a line.
  assert.equal(into("![[a.jpg]] ![[b.jpg]] ![[c.jpg]]", [0, 0], 0, 2), "![[b.jpg]] ![[a.jpg]] ![[c.jpg]]");
});

test("gallery picture: dragged out between blocks, the rest stay one gallery", () => {
  assert.equal(out(G3, [3, 0], 0), "![[b.jpg]]\n\nIntro.\n\n![[a.jpg]]\n![[c.jpg]]\n\n![[x.jpg]]\n\nEnd.");
  assert.equal(out(G3, [3, 0], 9), "Intro.\n\n![[a.jpg]]\n![[c.jpg]]\n\n![[x.jpg]]\n\nEnd.\n\n![[b.jpg]]");
  // Out of a line it shares: only its embed moves.
  assert.equal(out("![[a.jpg]] ![[b.jpg|Cap]]\n![[c.jpg]]\n\nEnd.", [0, 1], 4), "![[a.jpg]]\n![[c.jpg]]\n\nEnd.\n\n![[b.jpg|Cap]]");
  // A gallery of two leaves a single picture.
  assert.equal(out("Text.\n\n![[a.jpg]]\n![[b.jpg]]", [3, 0], 0), "![[b.jpg]]\n\nText.\n\n![[a.jpg]]");
});

test("gallery picture: into another gallery", () => {
  const t = "![[a.jpg]]\n![[b.jpg]]\n\n![[c.jpg]]\n![[d.jpg]]";
  assert.deepEqual(gaps(t, 0).filter((g) => g.startsWith("3:")), ["3:0", "3:1", "3:2"]);
  assert.equal(into(t, [0, 0], 3, 1), "![[b.jpg]]\n\n![[c.jpg]]\n![[a.jpg]]\n![[d.jpg]]");
});

test("drop: a target that is not offered changes nothing", () => {
  assert.equal(into(G3, [6, 0], 2, 4), null);
  assert.equal(into(G3, [6, 0], 3, 0), null); // not a gallery's first line
  assert.equal(into("> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n\n![[x.jpg]]", [4, 0], 1, 1), null);
});
