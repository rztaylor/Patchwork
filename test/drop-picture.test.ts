import test from "node:test";
import assert from "node:assert/strict";
import { canDragPicture, collageDropTargets, draggableLines, dragSource, drop as dropAt, dropPicture, dropTargets, moveIntoCollage, type DropTarget } from "../src/core/drop.ts";
import { embedForCollage } from "../src/core/embedEdit.ts";
import { findFloatablePictures } from "../src/core/float.ts";
import { pictureAtCursor, runAt } from "../src/core/noteLines.ts";
import { findEmbedSpans } from "../src/core/embed.ts";
import { readNote } from "./read-note.ts";

const ON = { sameLine: true };
const linesOf = (text: string) => text.split("\n");
type G = { sameLine: boolean } | null;
const drop = (text: string, line: number, to: number, g: G = ON) =>
  dropPicture(readNote(text), { line, index: 0 }, g, { kind: "line", line: to })?.lines.join("\n") ?? null;
const dropSlots = (lines: string[], at: { line: number; index: number }, g: G) =>
  dropTargets(readNote(lines), at, g).filter((t) => t.kind === "line").map((t) => t.line);
const gaps = (text: string, line: number, index = 0, g: G = ON) =>
  dropTargets(readNote(text), { line, index }, g).filter((t): t is Extract<DropTarget, { kind: "gap" }> => t.kind === "gap").map((t) => `${t.line}:${t.gap}`);
const into = (text: string, at: [number, number], run: number, gap: number, g: G = ON) =>
  dropPicture(readNote(text), { line: at[0], index: at[1] }, g, { kind: "gap", line: run, gap })?.lines.join("\n") ?? null;
const ontos = (text: string, line: number, index = 0, g: G = ON) =>
  dropTargets(readNote(text), { line, index }, g).filter((t): t is Extract<DropTarget, { kind: "picture" }> => t.kind === "picture").map((t) => `${t.line}:${t.after ? "after" : "before"}`);
const onto = (text: string, at: [number, number], line: number, after: boolean, g: G = ON) =>
  dropPicture(readNote(text), { line: at[0], index: at[1] }, g, { kind: "picture", line, after })?.lines.join("\n") ?? null;
const out = (text: string, at: [number, number], to: number, g: G = ON) =>
  dropPicture(readNote(text), { line: at[0], index: at[1] }, g, { kind: "line", line: to })?.lines.join("\n") ?? null;

const T = "Intro.\n\n![[x.jpg]]\n\nFirst.\nSecond.\n\n# Heading\nBody.\n\nEnd.";

test("drop slots: between blocks and before headings, none next to the picture", () => {
  // Blocks start at 0 (Intro), 4 (First), 7 (Heading), 10 (End); the end is 11. Line 2 is the picture.
  assert.deepEqual(dropSlots(linesOf(T), { line: 2, index: 0 }, ON), [0, 7, 10, 11]);
  // A heading inside a paragraph is a slot too.
  assert.deepEqual(dropSlots(linesOf("![[x.jpg]]\n\nText.\n## Sub\nMore."), { line: 0, index: 0 }, ON), [3, 5]);
});

test("drop slots: none inside a code block, and the end stays before trailing blank lines", () => {
  const t = "![[x.jpg]]\n\n```\n# not a heading\n\nstill code\n```\n\nEnd.\n";
  assert.deepEqual(dropSlots(linesOf(t), { line: 0, index: 0 }, ON), [8, 9]);
  assert.equal(drop(t, 0, 9), "```\n# not a heading\n\nstill code\n```\n\nEnd.\n\n![[x.jpg]]\n");
});

test("drop: moves only the picture's line, with a blank line on each side", () => {
  assert.equal(drop(T, 2, 0), "![[x.jpg]]\n\nIntro.\n\nFirst.\nSecond.\n\n# Heading\nBody.\n\nEnd.");
  assert.equal(drop(T, 2, 7), "Intro.\n\nFirst.\nSecond.\n\n![[x.jpg]]\n\n# Heading\nBody.\n\nEnd.");
  assert.equal(drop(T, 2, 11), "Intro.\n\nFirst.\nSecond.\n\n# Heading\nBody.\n\nEnd.\n\n![[x.jpg]]");
  // Before a heading that has no blank line above it.
  assert.equal(drop("![[x.jpg]]\n\nText.\n## Sub\nMore.", 0, 3), "Text.\n\n![[x.jpg]]\n\n## Sub\nMore.");
  // The line after the drop is where the picture is now.
  assert.equal(dropPicture(readNote(T), { line: 2, index: 0 }, ON, { kind: "line", line: 7 })?.line, 5);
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
  assert.deepEqual(dropSlots(linesOf(t), { line: 0, index: 0 }, ON), [5, 6]);
  assert.equal(drop(t, 0, 5), "![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg]]\n\nText.");
});

test("drop: a slot not offered changes nothing", () => {
  assert.equal(drop(T, 2, 2), null);
  assert.equal(drop(T, 2, 4), null);
  assert.equal(drop(T, 2, 5), null); // inside a paragraph
});

test("can drag: only a picture alone on its line, outside lists, quotes, code and the properties", () => {
  const can = (text: string, line: number, g: { sameLine: boolean } | null = ON) => canDragPicture(readNote(text), { line, index: 0 }, g);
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

test("draggableLines: the single pictures alone on their line, the same as asking about each", () => {
  const lines = linesOf([
    "---", "cover: x", "---", "![[a.jpg]]", "", "Text ![[b.jpg]]", "", "![[c.jpg]]", "![[d.jpg]]", "", "![[e.jpg]] ![[f.jpg]]", "",
    "- ![[g.jpg]]", "", "> ![[h.jpg]]", "", "```", "![[i.jpg]]", "```", "[![[j.jpg]]](https://a.b)", "", "![[k.jpg|pw:float=left]]  ", "",
    "![[l.jpg]] text", "", "![m](m.jpg)", "", "![[n.jpg]] [![o](o.jpg)](https://a.b)",
  ].join("\n"));
  const draggable = (g: G) => [...draggableLines(readNote(lines), findFloatablePictures(readNote(lines), 40, g), g)];
  assert.deepEqual(draggable(ON), [3, 21, 25]);
  assert.deepEqual(draggable(null), [3, 7, 8, 21, 25]);
  for (const g of [ON, null, { sameLine: false }]) {
    const each = findFloatablePictures(readNote(lines), 40, g).filter((p) => canDragPicture(readNote(lines), pictureAtCursor(lines, p.line, p.from)!, g));
    assert.deepEqual(draggable(g), each.map((p) => p.line));
  }
});

test("draggableLines: a picture given from a gallery, list, quote or code is not one that can be dragged on its own", () => {
  const lines = linesOf("![[a.jpg]]\n![[b.jpg]]\n\n- ![[c.jpg]]\n\n> ![[d.jpg]]\n\n```\n![[e.jpg]]\n```\n\n![[f.jpg]]");
  const all = lines.flatMap((text, line) => findEmbedSpans(text).map((s) => ({ line, from: s.from, to: s.to })));
  assert.deepEqual([...draggableLines(readNote(lines), all, ON)], [11]);
  assert.deepEqual([...draggableLines(readNote(lines), all, null)], [0, 1, 11]);
});

test("can drag: never a picture in indented code or indented under a list item (PAT-222)", () => {
  const can = (text: string, line: number, g: G = ON) => canDragPicture(readNote(text), { line, index: 0 }, g);
  const code = "Text.\n\n    ![[a.jpg]]\n    ![[b.jpg]]\n\nEnd.";
  const list = "- item\n  ![[a.jpg]]\n  ![[b.jpg]]\n\nEnd.";
  for (const text of [code, list, "Text.\n\n\t![[a.jpg]]\n\nEnd.", "1. item\n\n    ![[a.jpg]]\n\nEnd."]) {
    for (const g of [ON, null]) {
      assert.equal(can(text, 2, g), false, text);
      assert.deepEqual(dropTargets(readNote(text), { line: 2, index: 0 }, g), [], text);
      assert.equal(dropPicture(readNote(text), { line: 2, index: 0 }, g, { kind: "line", line: 0 }), null, text);
    }
  }
  // Nor are they somewhere to drop another picture: no gallery gaps, no picture to join.
  for (const text of [code, list]) {
    const t = `${text}\n\n![[x.jpg]]`;
    assert.deepEqual(gaps(t, 7), [], text);
    assert.deepEqual(ontos(t, 7), [], text);
    assert.equal(into(t, [7, 0], 2, 1), null, text);
    assert.equal(onto(t, [7, 0], 2, true), null, text);
  }
  assert.deepEqual(ontos("- item\n\n  ![[a.jpg]]\n\n![[x.jpg]]", 4), []);
  // A picture straight after a list item is drawn as a line of its own, and can be dragged.
  assert.equal(can("- item\n![[x.jpg]]\n\nText.", 1), true);
});

test("drop places: before a heading as the note reads it, never a line of code that looks like one (PAT-222)", () => {
  const slots = (text: string) => dropSlots(linesOf(text), { line: 0, index: 0 }, ON);
  // Indented up to three spaces, or with nothing after the marks, it is still a heading.
  assert.deepEqual(slots("![[x.jpg]]\n\nText.\n  ## Sub\nMore.\n###\nEnd."), [3, 5, 7]);
  assert.deepEqual(slots("![[x.jpg]]\n\nText.\n#tag\nMore."), [5]);
  // A tab is four columns, so this goes on with the paragraph.
  assert.deepEqual(slots("![[x.jpg]]\n\nText.\n\t# not\nMore."), [5]);
  // Indented code after a blank line, also when it holds a fence: one block, nothing offered inside it.
  assert.deepEqual(slots("![[x.jpg]]\n\n    ```\n    # not a heading\n\nEnd.\n# Real"), [5, 6, 7]);
  // A heading in a list item is the item's, as a heading in the properties is theirs.
  assert.deepEqual(slots("![[x.jpg]]\n\n- item\n  # in the item\n\nEnd."), [5, 6]);
});

test("drop: under the frontmatter, the first slot is the body's first block", () => {
  const t = "---\na: 1\n---\nText.\n\n![[x.jpg]]";
  assert.deepEqual(dropSlots(linesOf(t), { line: 5, index: 0 }, ON), [3]);
  assert.equal(drop(t, 5, 3), "---\na: 1\n---\n\n![[x.jpg]]\n\nText.");
});

const G3 = "Intro.\n\n![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n\n![[x.jpg]]\n\nEnd.";

test("gallery gaps: a single picture can go into every gap of a gallery", () => {
  assert.deepEqual(gaps(G3, 6), ["2:0", "2:1", "2:2", "2:3"]);
  assert.equal(into(G3, [6, 0], 2, 0), "Intro.\n\n![[x.jpg]]\n![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n\nEnd.");
  assert.equal(into(G3, [6, 0], 2, 1), "Intro.\n\n![[a.jpg]]\n![[x.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n\nEnd.");
  assert.equal(into(G3, [6, 0], 2, 3), "Intro.\n\n![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n![[x.jpg]]\n\nEnd.");
  // The line it lands on, for the cursor.
  assert.equal(dropPicture(readNote(G3), { line: 6, index: 0 }, ON, { kind: "gap", line: 2, gap: 1 })?.line, 3);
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

test("gallery gaps: none with galleries off", () => {
  assert.deepEqual(gaps("![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg]]", 3, 0, null), []);
});

test("gallery gaps: a picture that stands alone joins as an ordinary picture (PAT-184)", () => {
  const t = "![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg|Lion|pw:float=left,40|pw:crop=1:1|pw:focus=20,30]]";
  assert.deepEqual(gaps(t, 3), ["0:0", "0:1", "0:2"]);
  assert.equal(into(t, [3, 0], 0, 2), "![[a.jpg]]\n![[b.jpg]]\n![[x.jpg|Lion|pw:crop=1:1|pw:focus=20,30]]");
  assert.equal(into("![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg|pw:center|300]]", [3, 0], 0, 0), "![[x.jpg|300]]\n![[a.jpg]]\n![[b.jpg]]");
  assert.equal(into("![[a.jpg]]\n![[b.jpg]]\n\n![x|pw:solo](x.jpg)", [3, 0], 0, 1), "![[a.jpg]]\n![x](x.jpg)\n![[b.jpg]]");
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

// --- PAT-156: dropping onto a collage ---------------------------------------------------------

const C = [
  "Intro.",
  "",
  "![[x.jpg|Lion|pw:float=left,40]]",
  "",
  "> [!collage]",
  "> ![[a.jpg]]",
  "> ![[b.jpg]]",
  "",
  "![[g1.jpg]]",
  "![[g2.jpg]]",
  "![[g3.jpg]]",
  "",
  "End.",
].join("\n");
const COLLAGE = { startLine: 4, endLine: 6 };

test("collage targets: every collage with room for one more, none for pictures that cannot be dragged", () => {
  const lines = C.split("\n");
  assert.deepEqual(collageDropTargets(readNote(lines), { line: 2, index: 0 }, ON, 9), [COLLAGE]);
  assert.deepEqual(collageDropTargets(readNote(lines), { line: 9, index: 0 }, ON, 9), [COLLAGE]);
  // A full collage takes no more.
  assert.deepEqual(collageDropTargets(readNote(lines), { line: 2, index: 0 }, ON, 2), []);
  // A collage picture is not dragged.
  assert.deepEqual(collageDropTargets(readNote(lines), { line: 5, index: 0 }, ON, 9), []);
  // A collage header inside a code block is not a collage.
  const fenced = ["![[x.jpg]]", "", "```", "> [!collage]", "> ![[a.jpg]]", "```"].join("\n").split("\n");
  assert.deepEqual(collageDropTargets(readNote(fenced), { line: 0, index: 0 }, ON, 9), []);
});

test("embedForCollage drops float, centre and size, and keeps caption, crop and focus", () => {
  assert.equal(embedForCollage("![[x.jpg|Lion|pw:float=left,40]]"), "![[x.jpg|Lion]]");
  assert.equal(embedForCollage("![[x.jpg|Lion|pw:center|300]]"), "![[x.jpg|Lion]]");
  assert.equal(embedForCollage("![[x.jpg|pw:crop=1:1|pw:focus=0.2,0.3|400x300]]"), "![[x.jpg|pw:crop=1:1|pw:focus=0.2,0.3]]");
  assert.equal(embedForCollage("![[x.jpg]]"), "![[x.jpg]]");
  assert.equal(embedForCollage("![Lion|pw:float=right|200](x.jpg)"), "![Lion](x.jpg)");
});

test("moveIntoCollage: a single picture above moves in, with the collage as the draft says", () => {
  const lines = C.split("\n");
  const draft = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[x.jpg|Lion]]";
  assert.equal(moveIntoCollage(readNote(lines), { line: 2, index: 0 }, ON, COLLAGE, draft, "![[x.jpg|Lion]]")?.join("\n"), [
    "Intro.",
    "",
    "> [!collage]",
    "> ![[a.jpg]]",
    "> ![[b.jpg]]",
    "> ![[x.jpg|Lion]]",
    "",
    "![[g1.jpg]]",
    "![[g2.jpg]]",
    "![[g3.jpg]]",
    "",
    "End.",
  ].join("\n"));
});

test("moveIntoCollage: a gallery picture below is cut out of its gallery", () => {
  const lines = C.split("\n");
  const draft = "> [!collage]\n> ![[g2.jpg]]\n> ![[a.jpg]]\n> ![[b.jpg]]";
  assert.equal(moveIntoCollage(readNote(lines), { line: 9, index: 0 }, ON, COLLAGE, draft, "![[g2.jpg]]")?.join("\n"), [
    "Intro.",
    "",
    "![[x.jpg|Lion|pw:float=left,40]]",
    "",
    "> [!collage]",
    "> ![[g2.jpg]]",
    "> ![[a.jpg]]",
    "> ![[b.jpg]]",
    "",
    "![[g1.jpg]]",
    "![[g3.jpg]]",
    "",
    "End.",
  ].join("\n"));
});

test("moveIntoCollage: a picture taken back out of the draft stays where it was", () => {
  const lines = C.split("\n");
  const draft = "> [!collage-2a]\n> ![[a.jpg]]\n> ![[b.jpg]]";
  const out = moveIntoCollage(readNote(lines), { line: 2, index: 0 }, ON, COLLAGE, draft, "![[x.jpg|Lion]]");
  assert.equal(out?.[2], "![[x.jpg|Lion|pw:float=left,40]]");
  assert.equal(out?.[4], "> [!collage-2a]");
  // A draft that changes nothing changes nothing.
  assert.equal(moveIntoCollage(readNote(lines), { line: 2, index: 0 }, ON, COLLAGE, "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]", "![[x.jpg|Lion]]"), null);
});

test("moveIntoCollage: nothing when the collage is no longer where it was", () => {
  const lines = C.split("\n");
  assert.equal(moveIntoCollage(readNote(lines), { line: 2, index: 0 }, ON, { startLine: 4, endLine: 5 }, "> [!collage]\n> ![[x.jpg]]", "![[x.jpg]]"), null);
  assert.equal(moveIntoCollage(readNote(lines), { line: 2, index: 0 }, ON, { startLine: 8, endLine: 10 }, "> [!collage]\n> ![[x.jpg]]", "![[x.jpg]]"), null);
});

test("moveIntoCollage: a collage already showing the same picture keeps the original when the dropped copy is removed (PAT-161)", () => {
  const lines = ["![[a.jpg]]", "", "> [!collage]", "> ![[a.jpg]]", "> ![[b.jpg]]"];
  const collage = { startLine: 2, endLine: 4 };
  // The draft as dropped: the copy added last. The picture moves in.
  const added = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[a.jpg]]";
  assert.deepEqual(moveIntoCollage(readNote(lines), { line: 0, index: 0 }, ON, collage, added, "![[a.jpg]]"), ["> [!collage]", "> ![[a.jpg]]", "> ![[b.jpg]]", "> ![[a.jpg]]"]);
  // Either copy removed in the draft: the single picture stays, and only the collage's other changes are written.
  const removed = "> [!collage-2a]\n> ![[b.jpg]]\n> ![[a.jpg]]";
  assert.deepEqual(moveIntoCollage(readNote(lines), { line: 0, index: 0 }, ON, collage, removed, "![[a.jpg]]"), ["![[a.jpg]]", "", "> [!collage-2a]", "> ![[b.jpg]]", "> ![[a.jpg]]"]);
  // Nothing changed at all: null.
  assert.equal(moveIntoCollage(readNote(lines), { line: 0, index: 0 }, ON, collage, "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]", "![[a.jpg]]"), null);
});

// PAT-184: dropping a picture on top of a single picture makes a gallery of the two.

test("onto a picture: each single picture is a target, before or after it", () => {
  const t = "![[a.jpg]]\n\nText.\n\n![[x.jpg]]";
  assert.deepEqual(ontos(t, 4), ["0:before", "0:after"]);
  assert.equal(onto(t, [4, 0], 0, false), "![[x.jpg]]\n![[a.jpg]]\n\nText.");
  assert.equal(onto(t, [4, 0], 0, true), "![[a.jpg]]\n![[x.jpg]]\n\nText.");
  // The line after the drop is the dropped picture's.
  assert.equal(dropPicture(readNote(t), { line: 4, index: 0 }, ON, { kind: "picture", line: 0, after: true })?.line, 1);
});

test("onto a picture: from just below it, and with the picture moving up the note", () => {
  assert.equal(onto("![[a.jpg]]\n\n![[x.jpg]]", [2, 0], 0, true), "![[a.jpg]]\n![[x.jpg]]");
  assert.equal(onto("![[x.jpg]]\n\nText.\n\n![[a.jpg]]\n\nEnd.", [0, 0], 4, false), "Text.\n\n![[x.jpg]]\n![[a.jpg]]\n\nEnd.");
});

test("onto a picture: a gallery picture leaves its gallery", () => {
  const t = "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n\n![[s.jpg]]";
  assert.deepEqual(ontos(t, 1), ["4:before", "4:after"]);
  assert.equal(onto(t, [1, 0], 4, true), "![[a.jpg]]\n![[c.jpg]]\n\n![[s.jpg]]\n![[b.jpg]]");
  assert.equal(onto("![[a.jpg]] ![[b.jpg]]\n\n![[s.jpg]]", [0, 1], 2, false), "![[a.jpg]]\n\n![[b.jpg]]\n![[s.jpg]]");
});

test("onto a picture: a picture right under text is set apart from it", () => {
  assert.equal(onto("Intro.\n![[a.jpg]]\nMore.\n\n![[x.jpg]]", [4, 0], 1, true), "Intro.\n\n![[a.jpg]]\n![[x.jpg]]\n\nMore.");
});

test("onto a picture: a dragged picture that stands alone joins as an ordinary one", () => {
  const t = "![[a.jpg]]\n\n![[x.jpg|Lion|pw:float=right,33|pw:crop=4:3]]";
  assert.deepEqual(ontos(t, 2), ["0:before", "0:after"]);
  assert.equal(onto(t, [2, 0], 0, false), "![[x.jpg|Lion|pw:crop=4:3]]\n![[a.jpg]]");
});

test("onto a picture: never a floated, centred or solo picture, itself, or with galleries off", () => {
  for (const p of ["![[a.jpg|pw:float=left,40]]", "![[a.jpg|pw:center]]", "![[a.jpg|pw:solo]]"]) {
    assert.deepEqual(ontos(`${p}\n\n![[x.jpg]]`, 2), [], p);
    assert.equal(onto(`${p}\n\n![[x.jpg]]`, [2, 0], 0, true), null, p);
  }
  assert.deepEqual(ontos("![[a.jpg]]\n\n![[x.jpg]]", 2, 0, null), []);
  assert.deepEqual(ontos("![[x.jpg]]\n\nText.", 0), []);
  // Pictures in a gallery, a list, a quote or beside text are not single pictures.
  assert.deepEqual(ontos("![[a.jpg]]\n![[b.jpg]]\n\n- ![[c.jpg]]\n\n> ![[d.jpg]]\n\nSee ![[e.jpg]]\n\n![[x.jpg]]", 10), []);
});

test("onto a picture: a floated picture dropped between blocks stays floated", () => {
  assert.equal(drop("![[x.jpg|pw:float=left,40]]\n\n![[a.jpg]]\n\nText.", 0, 4), "![[a.jpg]]\n\n![[x.jpg|pw:float=left,40]]\n\nText.");
});

// PAT-195: cases the mutation check found no test for.

test("can drag: not a picture number the line does not have", () => {
  const t = linesOf("![[a.jpg]]\n![[b.jpg]]");
  assert.equal(canDragPicture(readNote(t), { line: 0, index: 0 }, ON), true);
  assert.equal(canDragPicture(readNote(t), { line: 0, index: 1 }, ON), false);
  assert.equal(canDragPicture(readNote(t), { line: 0, index: -1 }, ON), false);
});

test("drop slots: none next to a picture whose line ends in spaces", () => {
  assert.deepEqual(dropSlots(linesOf("Intro.\n\n![[x.jpg]]  \n\nEnd."), { line: 2, index: 0 }, ON), [0, 5]);
});

test("onto a picture: from the line right below it, the dragged copy is the one that goes", () => {
  // A floated picture stands alone, so the two lines are not a gallery yet.
  assert.equal(onto("![[a.jpg]]\n![[x.jpg|pw:float=left,40]]\n\nText.", [1, 0], 0, true), "![[a.jpg]]\n![[x.jpg]]\n\nText.");
});

test("gallery picture: moves to an earlier place on the line it shares", () => {
  assert.equal(into("![[a.jpg]] ![[b.jpg]] ![[c.jpg]]", [0, 2], 0, 1), "![[a.jpg]] ![[c.jpg]] ![[b.jpg]]");
});

test("drop itself: next to the dragged picture on a shared line changes nothing, the spaces after it included", () => {
  const lines = linesOf("![[a.jpg]]  ![[b.jpg]]");
  const at = { line: 0, index: 0 };
  assert.equal(dropAt(readNote(lines), at, ON, dragSource(readNote(lines), at, ON)!, { kind: "gap", line: 0, gap: 1 }), null);
});

test("drop: null for a picture that cannot be dragged", () => {
  assert.equal(dropPicture(readNote("Text ![[x.jpg]] more.\n\nEnd."), { line: 0, index: 0 }, ON, { kind: "line", line: 3 }), null);
});

// `drop` itself, which dropPicture calls only with a place it knows: it refuses the others too.

test("drop itself: onto a picture, null outside the note, on the dragged picture and with galleries off", () => {
  const lines = linesOf("![[a.jpg]]\n\n![[x.jpg|pw:float=left,40]]");
  const at = { line: 2, index: 0 };
  const to = (line: number, g: G = ON) => dropAt(readNote(lines), at, g, { kind: "single" }, { kind: "picture", line, after: false });
  assert.deepEqual(to(0), { lines: ["![[x.jpg]]", "![[a.jpg]]"], line: 0 });
  assert.equal(to(-1), null);
  assert.equal(to(lines.length), null);
  assert.equal(to(at.line), null);
  assert.equal(to(0, null), null);
});

test("drop itself: into a gallery, null for a gap it does not have and for a line that starts no gallery", () => {
  const lines = linesOf("![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg]]");
  const to = (line: number, gap: number, g: G = ON) => dropAt(readNote(lines), { line: 3, index: 0 }, g, { kind: "single" }, { kind: "gap", line, gap });
  assert.deepEqual(to(0, 2), { lines: ["![[a.jpg]]", "![[b.jpg]]", "![[x.jpg]]"], line: 2 });
  assert.equal(to(0, -1), null);
  assert.equal(to(0, 3), null);
  assert.equal(to(1, 1), null);
  assert.equal(to(0, 1, null), null);
});

test("drop itself: null when the picture is no longer in the gallery it was dragged from", () => {
  const src = dragSource(readNote("![[x.jpg]]\n![[y.jpg]]\n\n![[a.jpg]]"), { line: 0, index: 0 }, ON)!;
  assert.equal(src.kind, "gallery");
  // The note changed since: the other picture of that gallery is gone.
  assert.equal(dropAt(readNote("![[x.jpg]]\n\n![[a.jpg]]"), { line: 0, index: 0 }, ON, src, { kind: "picture", line: 2, after: true }), null);
});

// PAT-213: the note's first picture leaving from above a divider must not leave `---` as the first line.

const ONE = "![[x.jpg]]\n\n---\n\n![[a.jpg]]\n\nText.";
const TWO = "![[x.jpg]]\n\n---\n\n![[a.jpg]]\n\n---\n\nEnd.";

test("above a divider: the first picture dropped between blocks leaves the divider a divider", () => {
  assert.equal(drop(ONE, 0, 6), "\n---\n\n![[a.jpg]]\n\n![[x.jpg]]\n\nText.");
  assert.equal(drop(TWO, 0, 9), "\n---\n\n![[a.jpg]]\n\n---\n\nEnd.\n\n![[x.jpg]]");
  // The line it is on, for the cursor, counts the blank line added at the top.
  assert.equal(dropPicture(readNote(ONE), { line: 0, index: 0 }, ON, { kind: "line", line: 6 })?.line, 5);
  // Its own place is still not offered.
  assert.deepEqual(dropSlots(linesOf(ONE), { line: 0, index: 0 }, ON), [4, 6, 7]);
});

test("above a divider: the first picture dropped onto another makes a gallery of the two", () => {
  assert.deepEqual(ontos(ONE, 0), ["4:before", "4:after"]);
  assert.equal(onto(ONE, [0, 0], 4, true), "\n---\n\n![[a.jpg]]\n![[x.jpg]]\n\nText.");
  assert.equal(onto(TWO, [0, 0], 4, false), "\n---\n\n![[x.jpg]]\n![[a.jpg]]\n\n---\n\nEnd.");
  assert.equal(dropPicture(readNote(TWO), { line: 0, index: 0 }, ON, { kind: "picture", line: 4, after: true })?.line, 4);
});

test("above a divider: the first picture dropped into a gallery or a collage leaves the divider a divider", () => {
  assert.equal(into("![[x.jpg]]\n\n---\n\n![[a.jpg]]\n![[b.jpg]]", [0, 0], 4, 2), "\n---\n\n![[a.jpg]]\n![[b.jpg]]\n![[x.jpg]]");
  const lines = linesOf("![[x.jpg]]\n\n---\n\n> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]");
  const draft = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[x.jpg]]";
  assert.equal(moveIntoCollage(readNote(lines), { line: 0, index: 0 }, ON, { startLine: 4, endLine: 6 }, draft, "![[x.jpg]]")?.join("\n"), `\n---\n\n${draft}`);
});

test("above a divider: a divider right under the picture, or with spaces, is kept too, and properties stay as they are", () => {
  assert.equal(drop("![[x.jpg]]\n---\n\nText.", 0, 4), "\n---\n\nText.\n\n![[x.jpg]]");
  assert.equal(drop("![[x.jpg]]\n\n---  \n\nText.", 0, 5), "\n---  \n\nText.\n\n![[x.jpg]]");
  // Real properties at the top: no line is added above them.
  assert.equal(drop("---\na: 1\n---\n![[x.jpg]]\n\nText.", 3, 6), "---\na: 1\n---\nText.\n\n![[x.jpg]]");
});

test("onto a picture: every place offered makes a gallery holding the dropped picture (PAT-213)", () => {
  const notes = [ONE, TWO, "![[x.jpg]]\n---\n![[a.jpg]]", "Intro.\n![[a.jpg]]\nMore.\n\n![[x.jpg]]", "---\na: 1\n---\n![[a.jpg]]\n\n![[x.jpg|pw:center]]",
    "![[a.jpg]]\n![[x.jpg|pw:solo]]\n![[b.jpg]]", "# H\n![[a.jpg]]\n- item\n\n![[x.jpg]]\n![[y.jpg]]", "  ![[a.jpg]]\n\n> Quote\n\n![[x.jpg]]"];
  for (const text of notes) {
    const lines = linesOf(text);
    const at = { line: lines.findIndex((l) => l.includes("x.jpg")), index: 0 };
    const targets = dropTargets(readNote(lines), at, ON).filter((t) => t.kind === "picture");
    assert.ok(targets.length > 0, text);
    for (const t of targets) {
      const r = dropPicture(readNote(lines), at, ON, t)!;
      assert.equal(runAt(readNote(r.lines), r.line, ON)?.embeds.length, 2, text);
      assert.ok(r.lines[r.line].includes("x.jpg"), text);
    }
  }
});

// PAT-214: the two places beside the dragged gallery picture are its own place, however its lines are written.

test("gallery picture: never offered its own place on a line it shares", () => {
  const t = "![[a.jpg]] ![[b.jpg]] ![[c.jpg]]";
  assert.deepEqual(gaps(t, 0, 0), ["0:2", "0:3"]);
  assert.deepEqual(gaps(t, 0, 1), ["0:0", "0:3"]);
  assert.deepEqual(gaps(t, 0, 2), ["0:0", "0:1"]);
  for (const [index, gap] of [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2], [2, 3]]) assert.equal(into(t, [0, index], 0, gap), null, `${index} at ${gap}`);
});

test("gallery picture: its own place is counted across lines, and spaces make no difference", () => {
  const t = "Text.\n\n![[a.jpg]] ![[b.jpg]]\n![[c.jpg]] ![[d.jpg]]";
  assert.deepEqual(gaps(t, 2, 1), ["2:0", "2:3", "2:4"]);
  assert.deepEqual(gaps(t, 3, 0), ["2:0", "2:1", "2:4"]);
  assert.deepEqual(gaps("![[a.jpg]]  ![[b.jpg]]", 0, 1), ["0:0"]);
  assert.deepEqual(gaps("![[a.jpg]]\n  ![[b.jpg]]", 1), ["0:0"]);
  // Another gallery offers every place.
  assert.deepEqual(gaps("![[a.jpg]] ![[b.jpg]]\n\n![[c.jpg]] ![[d.jpg]]", 0), ["0:2", "2:0", "2:1", "2:2"]);
});

test("gallery picture: past a copy of itself nothing would change, so that place is not offered", () => {
  assert.deepEqual(gaps("![[a.jpg]]\n![[a.jpg]]\n![[b.jpg]]", 0), ["0:3"]);
});
