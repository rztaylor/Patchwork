// Exactly where a picture lands when it is dragged or moved (PAT-277): whole notes, for every place a picture can go.
// The other drag tests look at one rule each; these fail if a picture lands a line or a block too far on.
// In the tables a note is written on one line: `/` ends a line, `//` is a blank line between two, a lone letter is
// that picture (`a` is `![[a.jpg]]`), and `@` is the line the picture is on afterwards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dropPicture, dropTargets, type DropTarget } from "../src/core/drop.ts";
import { cutRun, pictureAtCursor, pictureInBlock, runAt } from "../src/core/noteLines.ts";
import { applyPictureAction, movePicture, type PictureAction, removeFromBlock } from "../src/core/regroup.ts";
import { readNote } from "./read-note.ts";

const ON = { sameLine: true };
const note = (short: string) => short.split("/").map((line) => (/^[a-z]( [a-z])*$/.test(line) ? line.replace(/[a-z]/g, "![[$&.jpg]]") : line));
const short = (r: { lines: string[]; line: number }) => `${r.lines.join("/").replace(/!\[\[([a-z])\.jpg\]\]/g, "$1")} @${r.line}`;
const place = (t: DropTarget) =>
  t.kind === "line" ? `before line ${t.line}` : t.kind === "gap" ? `gallery ${t.line}, gap ${t.gap}` : `${t.after ? "after" : "before"} picture ${t.line}`;

/** Every place the picture `name` can be dropped, with the note after it. */
function drops(text: string, name: string): Record<string, string> {
  const lines = note(text);
  const line = lines.findIndex((l) => l.includes(`[${name}.jpg`));
  const at = { line, index: lines[line].split("![[").findIndex((part) => part.startsWith(`${name}.jpg`)) - 1 };
  const index = readNote(lines);
  return Object.fromEntries(dropTargets(index, at, ON).map((t) => [place(t), short(dropPicture(index, at, ON, t)!)]));
}

/** The note after Move up (-1) or Move down (1) on the picture `name`; null when it cannot move. */
function move(text: string, name: string, dir: -1 | 1, g: typeof ON | null = ON): string | null {
  const lines = note(text);
  const r = movePicture(readNote(lines), { line: lines.indexOf(`![[${name}.jpg]]`), index: 0 }, g, dir);
  return r && short(r);
}

test("drop everywhere: a gallery with a picture to a line, with text below", () => {
  assert.deepEqual(drops("Intro//a/b/c//Text//More", "a"), {
    "before line 0": "a//Intro//b/c//Text//More @0",
    "before line 2": "Intro//a//b/c//Text//More @2",
    "before line 6": "Intro//b/c//a//Text//More @5",
    "before line 8": "Intro//b/c//Text//a//More @7",
    "before line 9": "Intro//b/c//Text//More//a @9",
    "gallery 2, gap 2": "Intro//b/a/c//Text//More @3",
    "gallery 2, gap 3": "Intro//b/c/a//Text//More @4",
  });
  assert.deepEqual(drops("Intro//a/b/c//Text//More", "b"), {
    "before line 0": "b//Intro//a/c//Text//More @0",
    "before line 2": "Intro//b//a/c//Text//More @2",
    "before line 6": "Intro//a/c//b//Text//More @5",
    "before line 8": "Intro//a/c//Text//b//More @7",
    "before line 9": "Intro//a/c//Text//More//b @9",
    "gallery 2, gap 0": "Intro//b/a/c//Text//More @2",
    "gallery 2, gap 3": "Intro//a/c/b//Text//More @4",
  });
  assert.deepEqual(drops("Intro//a/b/c//Text//More", "c"), {
    "before line 0": "c//Intro//a/b//Text//More @0",
    "before line 2": "Intro//c//a/b//Text//More @2",
    "before line 6": "Intro//a/b//c//Text//More @5",
    "before line 8": "Intro//a/b//Text//c//More @7",
    "before line 9": "Intro//a/b//Text//More//c @9",
    "gallery 2, gap 0": "Intro//c/a/b//Text//More @2",
    "gallery 2, gap 1": "Intro//a/c/b//Text//More @3",
  });
});

test("drop everywhere: pictures sharing a line, with another gallery below", () => {
  assert.deepEqual(drops("Intro//a b/c//Text//x/y", "a"), {
    "before line 0": "a//Intro//b/c//Text//x/y @0",
    "before line 2": "Intro//a//b/c//Text//x/y @2",
    "before line 5": "Intro//b/c//a//Text//x/y @5",
    "before line 7": "Intro//b/c//Text//a//x/y @7",
    "before line 9": "Intro//b/c//Text//x/y//a @10",
    "gallery 2, gap 2": "Intro//b/a/c//Text//x/y @3",
    "gallery 2, gap 3": "Intro//b/c/a//Text//x/y @4",
    "gallery 7, gap 0": "Intro//b/c//Text//a/x/y @7",
    "gallery 7, gap 1": "Intro//b/c//Text//x/a/y @8",
    "gallery 7, gap 2": "Intro//b/c//Text//x/y/a @9",
  });
  assert.deepEqual(drops("Intro//a b/c//Text//x/y", "b"), {
    "before line 0": "b//Intro//a/c//Text//x/y @0",
    "before line 2": "Intro//b//a/c//Text//x/y @2",
    "before line 5": "Intro//a/c//b//Text//x/y @5",
    "before line 7": "Intro//a/c//Text//b//x/y @7",
    "before line 9": "Intro//a/c//Text//x/y//b @10",
    "gallery 2, gap 0": "Intro//b/a/c//Text//x/y @2",
    "gallery 2, gap 3": "Intro//a/c/b//Text//x/y @4",
    "gallery 7, gap 0": "Intro//a/c//Text//b/x/y @7",
    "gallery 7, gap 1": "Intro//a/c//Text//x/b/y @8",
    "gallery 7, gap 2": "Intro//a/c//Text//x/y/b @9",
  });
  assert.deepEqual(drops("Intro//a b/c//Text//x/y", "c"), {
    "before line 0": "c//Intro//a b//Text//x/y @0",
    "before line 2": "Intro//c//a b//Text//x/y @2",
    "before line 5": "Intro//a b//c//Text//x/y @4",
    "before line 7": "Intro//a b//Text//c//x/y @6",
    "before line 9": "Intro//a b//Text//x/y//c @9",
    "gallery 2, gap 0": "Intro//c/a b//Text//x/y @2",
    "gallery 2, gap 1": "Intro//a c b//Text//x/y @2",
    "gallery 7, gap 0": "Intro//a b//Text//c/x/y @6",
    "gallery 7, gap 1": "Intro//a b//Text//x/c/y @7",
    "gallery 7, gap 2": "Intro//a b//Text//x/y/c @8",
  });
});

test("drop everywhere: up from the lower of two galleries", () => {
  assert.deepEqual(drops("Intro//a b/c//Text//x/y", "x"), {
    "before line 0": "x//Intro//a b/c//Text//y @0",
    "before line 2": "Intro//x//a b/c//Text//y @2",
    "before line 5": "Intro//a b/c//x//Text//y @5",
    "before line 7": "Intro//a b/c//Text//x//y @7",
    "before line 9": "Intro//a b/c//Text//y//x @9",
    "gallery 2, gap 0": "Intro//x/a b/c//Text//y @2",
    "gallery 2, gap 1": "Intro//a x b/c//Text//y @2",
    "gallery 2, gap 2": "Intro//a b/x/c//Text//y @3",
    "gallery 2, gap 3": "Intro//a b/c/x//Text//y @4",
    "gallery 7, gap 2": "Intro//a b/c//Text//y/x @8",
  });
  assert.deepEqual(drops("Intro//a b/c//Text//x/y", "y"), {
    "before line 0": "y//Intro//a b/c//Text//x @0",
    "before line 2": "Intro//y//a b/c//Text//x @2",
    "before line 5": "Intro//a b/c//y//Text//x @5",
    "before line 7": "Intro//a b/c//Text//y//x @7",
    "before line 9": "Intro//a b/c//Text//x//y @9",
    "gallery 2, gap 0": "Intro//y/a b/c//Text//x @2",
    "gallery 2, gap 1": "Intro//a y b/c//Text//x @2",
    "gallery 2, gap 2": "Intro//a b/y/c//Text//x @3",
    "gallery 2, gap 3": "Intro//a b/c/y//Text//x @4",
    "gallery 7, gap 0": "Intro//a b/c//Text//y/x @7",
  });
});

test("drop everywhere: a gallery of two leaves a single picture", () => {
  assert.deepEqual(drops("a/b//Text", "a"), {
    "before line 0": "a//b//Text @0",
    "before line 3": "b//a//Text @2",
    "before line 4": "b//Text//a @4",
    "gallery 0, gap 2": "b/a//Text @1",
  });
  assert.deepEqual(drops("a/b//Text", "b"), {
    "before line 0": "b//a//Text @0",
    "before line 3": "a//b//Text @2",
    "before line 4": "a//Text//b @4",
    "gallery 0, gap 0": "b/a//Text @0",
  });
});

test("drop everywhere: onto a single picture in a paragraph", () => {
  assert.deepEqual(drops("a b c//Text/x/Text", "a"), {
    "before line 0": "a//b c//Text/x/Text @0",
    "before line 2": "b c//a//Text/x/Text @2",
    "before line 5": "b c//Text/x/Text//a @6",
    "gallery 0, gap 2": "b a c//Text/x/Text @0",
    "gallery 0, gap 3": "b c/a//Text/x/Text @1",
    "before picture 3": "b c//Text//a/x//Text @4",
    "after picture 3": "b c//Text//x/a//Text @5",
  });
  assert.deepEqual(drops("a b c//Text/x/Text", "b"), {
    "before line 0": "b//a c//Text/x/Text @0",
    "before line 2": "a c//b//Text/x/Text @2",
    "before line 5": "a c//Text/x/Text//b @6",
    "gallery 0, gap 0": "b/a c//Text/x/Text @0",
    "gallery 0, gap 3": "a c/b//Text/x/Text @1",
    "before picture 3": "a c//Text//b/x//Text @4",
    "after picture 3": "a c//Text//x/b//Text @5",
  });
  assert.deepEqual(drops("a b c//Text/x/Text", "c"), {
    "before line 0": "c//a b//Text/x/Text @0",
    "before line 2": "a b//c//Text/x/Text @2",
    "before line 5": "a b//Text/x/Text//c @6",
    "gallery 0, gap 0": "c/a b//Text/x/Text @0",
    "gallery 0, gap 1": "a c b//Text/x/Text @0",
    "before picture 3": "a b//Text//c/x//Text @4",
    "after picture 3": "a b//Text//x/c//Text @5",
  });
});

test("drop everywhere: a single picture out of a paragraph and into a gallery", () => {
  assert.deepEqual(drops("a b c//Text/x/Text", "x"), {
    "before line 0": "x//a b c//Text/Text @0",
    "before line 2": "a b c//x//Text/Text @2",
    "before line 5": "a b c//Text/Text//x @5",
    "gallery 0, gap 0": "x/a b c//Text/Text @0",
    "gallery 0, gap 1": "a x b c//Text/Text @0",
    "gallery 0, gap 2": "a b x c//Text/Text @0",
    "gallery 0, gap 3": "a b c/x//Text/Text @1",
  });
});

test("drop everywhere: from under the properties", () => {
  assert.deepEqual(drops("---/k: v/---/a/b/c//Text", "a"), {
    "before line 3": "---/k: v/---//a//b/c//Text @4",
    "before line 7": "---/k: v/---/b/c//a//Text @6",
    "before line 8": "---/k: v/---/b/c//Text//a @8",
    "gallery 3, gap 2": "---/k: v/---/b/a/c//Text @4",
    "gallery 3, gap 3": "---/k: v/---/b/c/a//Text @5",
  });
  assert.deepEqual(drops("---/k: v/---/a/b/c//Text", "c"), {
    "before line 3": "---/k: v/---//c//a/b//Text @4",
    "before line 7": "---/k: v/---/a/b//c//Text @6",
    "before line 8": "---/k: v/---/a/b//Text//c @8",
    "gallery 3, gap 0": "---/k: v/---/c/a/b//Text @3",
    "gallery 3, gap 1": "---/k: v/---/a/c/b//Text @4",
  });
});

test("move up and down past a gallery, a divider and text", () => {
  assert.equal(move("x//a/b//---//Text", "x", -1), null);
  assert.equal(move("x//a/b//---//Text", "x", 1), "a/b//x//---//Text @3");
  assert.equal(move("Text//a/b//x", "x", -1), "Text//x//a/b @2");
  assert.equal(move("Text//a/b//x", "x", 1), null);
  assert.equal(move("Text//---//x//More", "x", -1), "Text//x//---//More @2");
  assert.equal(move("Text//---//x//More", "x", 1), "Text//---//More//x @6");
  assert.equal(move("Text/x/a/b", "a", -1), "a//Text/x/b @0");
  assert.equal(move("Text/x/a/b", "a", 1), "Text/x/b//a @4");
  assert.equal(move("Text/x/More", "x", -1), "x//Text/More @0");
  assert.equal(move("Text/x/More", "x", 1), "Text/More//x @3");
  assert.equal(move("Text//x//# Heading/More", "x", -1), "x//Text//# Heading/More @0");
  assert.equal(move("Text//x//# Heading/More", "x", 1), "Text//# Heading/More//x @5");
});

test("move up and down at the start and end of the note", () => {
  assert.equal(move("x//Text", "x", -1), null);
  assert.equal(move("x//Text", "x", 1), "Text//x @2");
  assert.equal(move("Text//x", "x", -1), "x//Text @0");
  assert.equal(move("Text//x", "x", 1), null);
  assert.equal(move("Text/x//More//", "x", -1), "x//Text//More// @0");
  assert.equal(move("Text/x//More//", "x", 1), "Text//More//x// @4");
  assert.equal(move("x//---//Text", "x", -1), null);
  assert.equal(move("x//---//Text", "x", 1), "/---//x//Text @3");
  assert.equal(move("---/k: v/---/x/Text//a/b", "x", -1), null);
  assert.equal(move("---/k: v/---/x/Text//a/b", "x", 1), "---/k: v/---/Text//x//a/b @5");
  assert.equal(move("x", "x", -1), null);
  assert.equal(move("x", "x", 1), null);
  assert.equal(move("//x//", "x", -1), null);
  assert.equal(move("//x//", "x", 1), null);
});

test("move up and down with galleries off, past each picture", () => {
  assert.equal(move("a/x/b", "a", -1, null), null);
  assert.equal(move("a/x/b", "a", 1, null), "x/b//a @3");
  assert.equal(move("a/x/b", "x", -1, null), "x//a/b @0");
  assert.equal(move("a/x/b", "x", 1, null), "a/b//x @3");
  assert.equal(move("a/x/b", "b", -1, null), "b//a/x @0");
  assert.equal(move("a/x/b", "b", 1, null), null);
  assert.equal(move("x//a/b//---//Text", "a", -1, null), "a//x//b//---//Text @0");
  assert.equal(move("x//a/b//---//Text", "a", 1, null), "x//b//a//---//Text @4");
});

test("a gallery line left with only its indentation goes with its picture", () => {
  const lines = ["  ![[a.jpg]]", "  ![[b.jpg]] ![[c.jpg]]", "", "Text"];
  const index = readNote(lines);
  assert.deepEqual(dropPicture(index, { line: 0, index: 0 }, ON, { kind: "line", line: 4 })?.lines, ["  ![[b.jpg]] ![[c.jpg]]", "", "Text", "", "![[a.jpg]]"]);
  // The indentation stays with the pictures that stay.
  assert.deepEqual(dropPicture(index, { line: 1, index: 0 }, ON, { kind: "line", line: 4 })?.lines, ["  ![[a.jpg]]", "  ![[c.jpg]]", "", "Text", "", "![[b.jpg]]"]);
});

test("pictures are looked up only in the lines asked for", () => {
  const lines = note("a b/c");
  assert.deepEqual(pictureInBlock(lines, 0, 1, 2), { line: 1, index: 0 });
  assert.equal(pictureInBlock(lines, 0, 0, 2), null);
  assert.equal(pictureInBlock(lines, 0, 5, 3), null);
  // Just after a picture the cursor is still on it.
  assert.deepEqual(pictureAtCursor(lines, 0, "![[a.jpg]]".length), { line: 0, index: 0 });
  // Nothing comes before a gallery's first picture to cut it from.
  assert.deepEqual(cutRun(lines, runAt(readNote(lines), 0, ON)!, [0]), lines);
});

test("an action that does not apply, or a picture that is not there, gives null", () => {
  const all: PictureAction[] = ["split", "takeOut", "moveToStart", "moveToEnd", "joinAbove", "joinBelow", "moveUp", "moveDown"];
  const nothing = (text: string, at: { line: number; index: number }, actions: PictureAction[], g: typeof ON | null = ON) => {
    for (const action of actions) assert.equal(applyPictureAction(readNote(note(text)), at, action, g), null, `${action} in ${text}`);
  };
  nothing("x", { line: 0, index: 0 }, all);
  nothing("Text/x/Text", { line: 1, index: 0 }, all.slice(0, 6));
  nothing("//x//", { line: 2, index: 0 }, all);
  nothing("a//b", { line: 0, index: 0 }, all.slice(0, 6), null);
  nothing("a/b/c", { line: 0, index: 0 }, ["split", "moveToStart"]);
  nothing("a/b/c", { line: 2, index: 0 }, ["moveToEnd"]);
  const text = "---/k: v/---/a/b";
  for (const at of [{ line: -1, index: 0 }, { line: 1, index: 0 }, { line: 5, index: 0 }, { line: 6, index: 0 }, { line: 3, index: -1 }, { line: 3, index: 1 }]) {
    nothing(text, at, all);
    assert.equal(removeFromBlock(readNote(note(text)), at, ON, () => undefined), null);
  }
});

test("taking the last picture out of a gallery adds no blank line before a heading right below", () => {
  assert.deepEqual(applyPictureAction(readNote(note("a/b/c/# Heading")), { line: 2, index: 0 }, "takeOut", ON), note("a/b//c/# Heading"));
  assert.deepEqual(applyPictureAction(readNote(note("a/b/c/# Heading")), { line: 1, index: 0 }, "takeOut", ON), note("a/c//b//# Heading"));
});
