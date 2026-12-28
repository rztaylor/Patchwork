import test from "node:test";
import assert from "node:assert/strict";
import { applyActionInBlock, applyPictureAction, MENU_ACTIONS, movePicture, pictureActions, pictureBlockKind, removeFromBlock, type PictureAction } from "../src/core/regroup.ts";
import { readBlockLines } from "../src/core/block.ts";
import { pictureAtCursor, pictureInBlock } from "../src/core/noteLines.ts";
import { textChange } from "../src/core/textChange.ts";
import { readNote } from "./read-note.ts";

const ON = { sameLine: true };
const linesOf = (text: string) => text.split("\n");
const run = (text: string, line: number, index: number, action: PictureAction, g: { sameLine: boolean } | null = ON) =>
  applyPictureAction(readNote(text), { line, index }, action, g)?.join("\n") ?? null;
const offered = (text: string, line: number, index = 0, g: { sameLine: boolean } | null = ON) =>
  pictureActions(readNote(text), { line, index }, g).map((a) => a.action);

test("split: a gallery is split before the picture, with a blank line", () => {
  const g = "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]";
  assert.equal(run(g, 1, 0, "split"), "![[a.jpg]]\n\n![[b.jpg]]\n![[c.jpg]]");
  assert.equal(run(g, 2, 0, "split"), "![[a.jpg]]\n![[b.jpg]]\n\n![[c.jpg]]");
  // Nothing before the first picture to split from.
  assert.equal(run(g, 0, 0, "split"), null);
});

test("split: pictures sharing a line are broken onto two lines", () => {
  assert.equal(run("![[a.jpg]] ![[b.jpg]]![[c.jpg]]", 0, 1, "split"), "![[a.jpg]]\n\n![[b.jpg]]![[c.jpg]]");
  assert.equal(run("![[a.jpg]] ![[b.jpg]]![[c.jpg]]", 0, 2, "split"), "![[a.jpg]] ![[b.jpg]]\n\n![[c.jpg]]");
});

test("split: a collage becomes two collages", () => {
  const c = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]";
  assert.equal(run(c, 3, 0, "split"), "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n\n> [!collage]\n> ![[c.jpg]]");
  assert.equal(run(c, 1, 0, "split"), null);
});

test("take out: the rest stay one gallery in order, the picture goes alone just after it", () => {
  const g = "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n![[d.jpg]]";
  assert.equal(run(g, 1, 0, "takeOut"), "![[a.jpg]]\n![[c.jpg]]\n![[d.jpg]]\n\n![[b.jpg]]");
  assert.equal(run(g, 0, 0, "takeOut"), "![[b.jpg]]\n![[c.jpg]]\n![[d.jpg]]\n\n![[a.jpg]]");
  // The last picture is already just after the rest.
  assert.equal(run(g, 3, 0, "takeOut"), "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n\n![[d.jpg]]");
  // The blank line before the text after the gallery is kept, not doubled.
  assert.equal(run(`${g}\n\nBelow`, 1, 0, "takeOut"), "![[a.jpg]]\n![[c.jpg]]\n![[d.jpg]]\n\n![[b.jpg]]\n\nBelow");
  // Not in a gallery: nothing to take out of.
  assert.equal(run("![[a.jpg]]", 0, 0, "takeOut"), null);
  assert.equal(run("![[a.jpg]]\n![[b.jpg]]", 0, 0, "takeOut", null), null);
});

test("take out: a picture sharing a line is cut out of it, and an emptied line goes", () => {
  assert.equal(run("![[a.jpg]] ![[b.jpg]] ![[c.jpg]]", 0, 1, "takeOut"), "![[a.jpg]] ![[c.jpg]]\n\n![[b.jpg]]");
  assert.equal(run("![[a.jpg]] ![[b.jpg]] ![[c.jpg]]", 0, 0, "takeOut"), "![[b.jpg]] ![[c.jpg]]\n\n![[a.jpg]]");
  assert.equal(run("![[a.jpg|Lion|pw:focus=20,30]]\n![[b.jpg]] ![[c.jpg]]", 0, 0, "takeOut"), "![[b.jpg]] ![[c.jpg]]\n\n![[a.jpg|Lion|pw:focus=20,30]]");
});

test("move to start/end: the picture leads or closes its gallery, the rest keep their order", () => {
  const g = "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n![[d.jpg]]";
  assert.equal(run(g, 2, 0, "moveToStart"), "![[c.jpg]]\n![[a.jpg]]\n![[b.jpg]]\n![[d.jpg]]");
  assert.equal(run(g, 1, 0, "moveToEnd"), "![[a.jpg]]\n![[c.jpg]]\n![[d.jpg]]\n![[b.jpg]]");
  // Already there: nothing to do.
  assert.equal(run(g, 0, 0, "moveToStart"), null);
  assert.equal(run(g, 3, 0, "moveToEnd"), null);
  // The lines around the gallery are untouched.
  assert.equal(run(`Top.\n\n${g}\n\nEnd.`, 3, 0, "moveToEnd"), "Top.\n\n![[a.jpg]]\n![[c.jpg]]\n![[d.jpg]]\n![[b.jpg]]\n\nEnd.");
});

test("move to start/end: a picture sharing a line is cut out of it onto its own line", () => {
  assert.equal(run("![[a.jpg]] ![[b.jpg]] ![[c.jpg]]", 0, 1, "moveToStart"), "![[b.jpg]]\n![[a.jpg]] ![[c.jpg]]");
  assert.equal(run("![[a.jpg]] ![[b.jpg]]\n![[c.jpg]]", 0, 0, "moveToEnd"), "![[b.jpg]]\n![[c.jpg]]\n![[a.jpg]]");
});

test("move to start/end: only in galleries", () => {
  assert.equal(run("![[a.jpg]]\n\nText.", 0, 0, "moveToEnd"), null);
  assert.equal(run("> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]", 1, 0, "moveToEnd"), null);
  assert.equal(run("![[a.jpg]]\n![[b.jpg]]", 0, 0, "moveToEnd", null), null);
});

test("take out: a gallery of two keeps its pictures in order", () => {
  assert.equal(run("![[a.jpg]]\n![[b.jpg]]", 0, 0, "takeOut"), "![[a.jpg]]\n\n![[b.jpg]]");
  assert.equal(run("![[a.jpg]]\n![[b.jpg]]", 1, 0, "takeOut"), "![[a.jpg]]\n\n![[b.jpg]]");
  assert.equal(run("![[a.jpg]] ![[b.jpg]]", 0, 0, "takeOut"), "![[a.jpg]]\n\n![[b.jpg]]");
});

test("join: two galleries, or a gallery and a picture, separated by blank lines", () => {
  const two = "![[a.jpg]]\n![[b.jpg]]\n\n\n![[c.jpg]]\n![[d.jpg]]";
  const joined = "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n![[d.jpg]]";
  assert.equal(run(two, 0, 0, "joinBelow"), joined);
  assert.equal(run(two, 5, 0, "joinAbove"), joined);
  assert.equal(run(two, 0, 0, "joinAbove"), null);
  assert.equal(run("![[a.jpg]]\n\n![[b.jpg]]", 2, 0, "joinAbove"), "![[a.jpg]]\n![[b.jpg]]");
});

test("join: only where the result is one gallery", () => {
  // Text below, not a picture.
  assert.equal(run("![[a.jpg]]\n\nSome text", 0, 0, "joinBelow"), null);
  // A picture that stands alone would not join the gallery.
  assert.equal(run("![[a.jpg]]\n\n![[b.jpg|pw:solo]]", 0, 0, "joinBelow"), null);
  // Next to each other already (no blank line): nothing to join.
  assert.equal(run("![[a.jpg|pw:solo]]\n![[b.jpg]]", 1, 0, "joinAbove"), null);
  // A collage is not a gallery.
  assert.equal(run("> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n\n![[c.jpg]]", 4, 0, "joinAbove"), null);
  // Galleries off.
  assert.equal(run("![[a.jpg]]\n\n![[b.jpg]]", 0, 0, "joinBelow", null), null);
  // Not past the frontmatter.
  assert.equal(run("---\na: 1\n---\n\n![[a.jpg]]", 4, 0, "joinAbove"), null);
});

test("move: a single picture moves past the whole paragraph below or above", () => {
  const t = "Intro.\n\n![[a.jpg]]\n\nFirst line.\nSecond line.\n\nEnd.";
  assert.equal(run(t, 2, 0, "moveDown"), "Intro.\n\nFirst line.\nSecond line.\n\n![[a.jpg]]\n\nEnd.");
  assert.equal(run(t, 2, 0, "moveUp"), "![[a.jpg]]\n\nIntro.\n\nFirst line.\nSecond line.\n\nEnd.");
});

test("move: passes a whole gallery, and never joins it", () => {
  const t = "![[x.jpg]]\n\n![[a.jpg]]\n![[b.jpg]]\n\nText.";
  assert.equal(run(t, 0, 0, "moveDown"), "![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg]]\n\nText.");
  assert.equal(run("![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg]]", 3, 0, "moveUp"), "![[x.jpg]]\n\n![[a.jpg]]\n![[b.jpg]]");
});

test("move: passes a code block whole, even with blank lines inside", () => {
  const t = "![[x.jpg]]\n\n```\ncode\n\nmore\n```\n\nEnd.";
  assert.equal(run(t, 0, 0, "moveDown"), "```\ncode\n\nmore\n```\n\n![[x.jpg]]\n\nEnd.");
});

test("move: at the ends of the note, or under the frontmatter, there is nothing to pass", () => {
  assert.equal(run("Text.\n\n![[x.jpg]]", 2, 0, "moveDown"), null);
  assert.equal(run("![[x.jpg]]\n\nText.", 0, 0, "moveUp"), null);
  assert.equal(run("---\na: 1\n---\n![[x.jpg]]\n\nText.", 3, 0, "moveUp"), null);
  // Moving to the end leaves no blank line behind at the old place.
  assert.equal(run("Text.\n\n![[x.jpg]]\n\nMore.", 2, 0, "moveDown"), "Text.\n\nMore.\n\n![[x.jpg]]");
});

test("move: a picture inside a paragraph first passes the rest of its paragraph", () => {
  // A picture that stands alone, stacked above a gallery in one paragraph.
  const t = "![[x.jpg|pw:solo]]\n![[a.jpg]]\n![[b.jpg]]\n\nEnd.";
  assert.equal(run(t, 0, 0, "moveDown"), "![[a.jpg]]\n![[b.jpg]]\n\n![[x.jpg|pw:solo]]\n\nEnd.");
});

test("move: the pictures left behind are not joined into a gallery", () => {
  // x stands alone between a and b; without it they would become a gallery.
  const t = "Top.\n\n![[a.jpg]]\n![[x.jpg|pw:solo]]\n![[b.jpg]]";
  assert.equal(run(t, 3, 0, "moveUp"), "Top.\n\n![[x.jpg|pw:solo]]\n\n![[a.jpg]]\n\n![[b.jpg]]");
});

test("move: only single pictures on a line of their own, outside quotes and code", () => {
  assert.equal(run("![[a.jpg]]\n![[b.jpg]]\n\nText.", 0, 0, "moveDown"), null); // in a gallery
  assert.equal(run("> ![[a.jpg]]\n\nText.", 0, 0, "moveDown"), null); // in a quote
  assert.equal(run("```\n![[a.jpg]]\n```\n\nText.", 1, 0, "moveDown"), null); // in code
  assert.equal(run("Look: ![[a.jpg]]\n\nText.", 0, 0, "moveDown"), null); // beside text
});

test("the actions offered for a picture", () => {
  const g = "Intro.\n\n![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n\n![[d.jpg]]";
  assert.deepEqual(offered(g, 2), ["moveToEnd", "takeOut", "joinBelow"]);
  assert.deepEqual(offered(g, 3), ["moveToStart", "moveToEnd", "takeOut", "split", "joinBelow"]);
  // Splitting before the last picture is taking it out: offered once.
  assert.deepEqual(offered(g, 4), ["moveToStart", "takeOut", "joinBelow"]);
  assert.deepEqual(offered(g, 6), ["moveUp", "joinAbove"]);
});

test("finding a picture in a block and at the cursor", () => {
  const lines = linesOf("![[a.jpg]] ![[b.jpg]]\n![[c.jpg]]");
  assert.deepEqual(pictureInBlock(lines, 0, 1, 1), { line: 0, index: 1 });
  assert.deepEqual(pictureInBlock(lines, 0, 1, 2), { line: 1, index: 0 });
  assert.equal(pictureInBlock(lines, 0, 1, 3), null);
  assert.deepEqual(pictureAtCursor(lines, 0, 13), { line: 0, index: 1 });
  assert.deepEqual(pictureAtCursor(lines, 1, 0), { line: 1, index: 0 });
  assert.equal(pictureAtCursor(linesOf("Text"), 0, 0), null);
});

test("the kind of block a picture is in", () => {
  assert.equal(pictureBlockKind(readNote("![[a.jpg]]\n![[b.jpg]]"), { line: 0, index: 0 }, ON), "gallery");
  assert.equal(pictureBlockKind(readNote("![[a.jpg]]"), { line: 0, index: 0 }, ON), "single");
  assert.equal(pictureBlockKind(readNote("> [!collage]\n> ![[a.jpg]]"), { line: 1, index: 0 }, ON), "collage");
});

test("textChange is the smallest single replacement", () => {
  assert.deepEqual(textChange("abc", "abc"), null);
  assert.deepEqual(textChange("a\nb", "a\n\nb"), { from: 2, to: 2, insert: "\n" });
  // Either blank line may go; what matters is that applying the change gives the new text.
  const before = "x\n\n\ny", after = "x\ny";
  const c = textChange(before, after)!;
  assert.equal(before.slice(0, c.from) + c.insert + before.slice(c.to), after);
  assert.equal(c.to - c.from, 2);
});

test("movePicture says where the picture went, for the cursor", () => {
  const r = movePicture(readNote("![[x.jpg]]\n\nText.\n\nEnd."), { line: 0, index: 0 }, ON, 1)!;
  assert.equal(r.lines[r.line], "![[x.jpg]]");
  assert.equal(r.line, 2);
  const up = movePicture(readNote("Text.\n\n![[x.jpg]]"), { line: 2, index: 0 }, ON, -1)!;
  assert.equal(up.lines[up.line], "![[x.jpg]]");
  assert.equal(up.line, 0);
});

const counts: Record<string, number> = { "3a": 3, "2a": 2 };
const remove = (text: string, line: number, index = 0, g: { sameLine: boolean } | null = ON) =>
  removeFromBlock(readNote(text), { line, index }, g, (id) => counts[id])?.join("\n") ?? null;

test("remove: a gallery picture's embed goes, and the rest stay one gallery", () => {
  assert.equal(remove("Intro\n\n![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]\n\nAfter", 3), "Intro\n\n![[a.jpg]]\n![[c.jpg]]\n\nAfter");
  // Sharing a line: cut out, the neighbours joined by a space; a line left empty goes.
  assert.equal(remove("![[a.jpg]] ![[b.jpg]] ![[c.jpg]]", 0, 1), "![[a.jpg]] ![[c.jpg]]");
  assert.equal(remove("![[a.jpg]]\n![[b.jpg]] ![[c.jpg]]", 1, 0), "![[a.jpg]]\n![[c.jpg]]");
  // A gallery of two leaves a single picture: no minimum, as undo is at hand.
  assert.equal(remove("![[a.jpg]]\n![[b.jpg]]", 0), "![[b.jpg]]");
});

test("remove: a collage picture goes; a layout that no longer fits switches to Auto", () => {
  assert.equal(remove("> [!collage-3a]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]", 2), "> [!collage]\n> ![[a.jpg]]\n> ![[c.jpg]]");
  assert.equal(remove("> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]", 1), "> [!collage]\n> ![[b.jpg]]\n> ![[c.jpg]]");
  // A collage of two becomes the other picture on its own, out of the callout.
  assert.equal(remove("Text\n\n> [!collage-2a]\n> ![[a.jpg|Sea]]\n> ![[b.jpg]]\n\nMore", 4), "Text\n\n![[a.jpg|Sea]]\n\nMore");
});

test("remove: a collage left with one picture keeps its title and its text (PAT-216)", () => {
  // Words written inside the collage stay, and so does its title: the collage is kept with one picture.
  assert.equal(
    remove("> [!collage] My title\n> ![[a.png]]\n> Some words I wrote\n> ![[b.png]]\n\nafter", 1),
    "> [!collage] My title\n> Some words I wrote\n> ![[b.png]]\n\nafter",
  );
  // A title alone keeps the callout, whatever fold marker comes before it; so does text alone.
  assert.equal(remove("> [!collage-2a] My title\n> ![[a.png]]\n> ![[b.png]]", 2), "> [!collage] My title\n> ![[a.png]]");
  assert.equal(remove("> [!collage]- My title\n> ![[a.png]]\n> ![[b.png]]", 2), "> [!collage]- My title\n> ![[a.png]]");
  assert.equal(remove("> [!collage]\n> ![[a.png]]\n> ![[b.png]]\n> Words", 1), "> [!collage]\n> ![[b.png]]\n> Words");
  assert.equal(remove("> [!collage]\n> ![[a.png]]\n> ![[b.png]] and words", 1), "> [!collage]\n> ![[b.png]] and words");
  // A fold marker or own settings are not a title: nothing the user wrote is lost with the callout.
  assert.equal(remove("> [!collage]+\n> ![[a.png]]\n> ![[b.png]]", 1), "![[b.png]]");
  assert.equal(remove("> [!collage|pw:gap=4] \n> ![[a.png]]\n> ![[b.png]]", 1), "![[b.png]]");
  // A header left inside by joining two collages counts too, if it has a title.
  assert.equal(remove("> [!collage]\n> ![[a.png]]\n> [!collage] Second\n> ![[b.png]]", 1), "> [!collage]\n> [!collage] Second\n> ![[b.png]]");
  assert.equal(remove("> [!collage]\n> ![[a.png]]\n> [!collage]\n> ![[b.png]]", 1), "![[b.png]]");
});

test("remove: the picture a collage becomes is kept apart from the text around it (PAT-216)", () => {
  assert.equal(remove("before\n> [!collage]\n> ![[a.png]]\n> ![[b.png]]\nafter", 2), "before\n\n![[b.png]]\n\nafter");
  // Pictures above would take it into their gallery; blank lines already there are not doubled.
  assert.equal(remove("![[x.png]]\n> [!collage]\n> ![[a.png]]\n> ![[b.png]]", 2), "![[x.png]]\n\n![[b.png]]");
  assert.equal(remove("before\n\n> [!collage]\n> ![[a.png]]\n> ![[b.png]]\n\nafter", 3), "before\n\n![[b.png]]\n\nafter");
  assert.equal(remove("> [!collage]\n> ![[a.png]]\n> ![[b.png]]", 1), "![[b.png]]");
  // Spaces around it in the callout do not come out with it: four before it would make it code.
  assert.equal(remove("> [!collage]\n> ![[a.png]]\n>     ![[b.png]] ", 1), "![[b.png]]");
});

test("remove: a single picture, or no picture, is not offered", () => {
  assert.equal(remove("Text\n\n![[a.jpg]]\n\nText", 2), null);
  assert.equal(remove("Text", 0), null);
  // With galleries off, image lines are not a gallery.
  assert.equal(remove("![[a.jpg]]\n![[b.jpg]]", 0, 0, null), null);
});

test("menu actions: no moves, and Split stays where it gives the same note as Move out (PAT-157)", () => {
  const menu = (text: string, line: number, index = 0) =>
    pictureActions(readNote(text), { line, index }, ON, MENU_ACTIONS).map((a) => a.action);
  const g = "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]";
  // Before the last picture, Split gives what Move out gave; with Move out left out, Split is kept.
  assert.deepEqual(menu(g, 2), ["split"]);
  assert.deepEqual(menu(g, 1), ["split"]);
  assert.deepEqual(menu(g, 0), []);
  // A single picture that could move up or down is offered only Join.
  const s = "Text.\n\n![[x.jpg]]\n\n![[a.jpg]]\n![[b.jpg]]\n\nEnd.";
  assert.deepEqual(menu(s, 2), ["joinBelow"]);
  // The full list still has the moves, for the commands.
  assert.ok(offered(s, 2).includes("moveUp"));
});

test("actions leave a collage shown in code unchanged (PAT-158)", () => {
  const fenced = "```md\n> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]\n```";
  for (const action of ["split", "joinAbove", "joinBelow", "takeOut", "moveUp", "moveDown", "moveToStart", "moveToEnd"] as const) {
    assert.equal(run(fenced, 3, 0, action), null, action);
  }
  assert.deepEqual(offered(fenced, 3), []);
  assert.equal(removeFromBlock(readNote(fenced), { line: 3, index: 0 }, ON, () => undefined), null);
  assert.equal(pictureBlockKind(readNote(fenced), { line: 3, index: 0 }, ON), "single");
  const indented = "Text\n\n    > [!collage]\n    > ![[a.jpg]]\n    > ![[b.jpg]]";
  assert.equal(run(indented, 4, 0, "split"), null);
  const props = "---\nx: >\n> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n---";
  assert.equal(run(props, 4, 0, "split"), null);
});

test("pictures in indented code or under a list item get no actions (PAT-222)", () => {
  const notes: [string, number][] = [
    ["Text\n\n    ![[a.jpg]]\n    ![[b.jpg]]\n\nafter", 3],
    ["Text\n\n\t![[a.jpg]]\n\nafter", 2],
    ["- item\n  ![[a.jpg]]\n  ![[b.jpg]]\n\nafter", 2],
    ["1. item\n\n    ![[a.jpg]]\n\n![[b.jpg]]", 2],
  ];
  for (const [text, line] of notes) {
    for (const action of ["split", "joinAbove", "joinBelow", "takeOut", "moveUp", "moveDown", "moveToStart", "moveToEnd"] as const) {
      assert.equal(run(text, line, 0, action), null, `${action}: ${text}`);
    }
    assert.deepEqual(offered(text, line), [], text);
    assert.equal(removeFromBlock(readNote(text), { line, index: 0 }, ON, () => undefined), null, text);
    assert.equal(pictureBlockKind(readNote(text), { line, index: 0 }, ON), "single", text);
    assert.equal(movePicture(readNote(text), { line, index: 0 }, ON, 1), null, text);
  }
});

test("a picture next to indented code or a list still has its actions (PAT-222)", () => {
  assert.equal(run("    code\n\n![[x.jpg]]\n\nText.", 2, 0, "moveDown"), "    code\n\nText.\n\n![[x.jpg]]");
  assert.equal(run("- item\n\n![[a.jpg]]\n![[b.jpg]]", 3, 0, "split"), "- item\n\n![[a.jpg]]\n\n![[b.jpg]]");
  // Moving up, a picture passes a whole indented code block or list as one block.
  assert.equal(run("Text.\n\n    one\n    two\n\n![[x.jpg]]", 5, 0, "moveUp"), "Text.\n\n![[x.jpg]]\n\n    one\n    two");
  // A line straight after a list item is drawn as its own line in the editor, and can be moved.
  assert.equal(run("- item\n![[x.jpg]]\n\nText.", 1, 0, "moveDown"), "- item\n\nText.\n\n![[x.jpg]]");
});

test("move down: the first picture passing a divider leaves it a divider, and Move up brings the picture back (PAT-213)", () => {
  const one = "![[x.jpg]]\n\n---\n\nText.";
  const two = "![[x.jpg]]\n\n---\n\nText.\n\n---\n\nEnd.";
  assert.equal(run(one, 0, 0, "moveDown"), "\n---\n\n![[x.jpg]]\n\nText.");
  assert.equal(run(two, 0, 0, "moveDown"), "\n---\n\n![[x.jpg]]\n\nText.\n\n---\n\nEnd.");
  const down = movePicture(readNote(two), { line: 0, index: 0 }, ON, 1)!;
  assert.equal(down.line, 3);
  assert.equal(movePicture(readNote(down.lines), { line: down.line, index: 0 }, ON, -1)?.lines.join("\n"), "\n![[x.jpg]]\n\n---\n\nText.\n\n---\n\nEnd.");
});

// The editor dialog names a picture by its place in its block, the commands and the picture menu by its line.
const inBlock = (text: string, line: number, n: number, action: PictureAction, g: { sameLine: boolean } | null = ON) =>
  applyActionInBlock(readNote(text), readBlockLines(readNote(text), line, true)!, n, action, g)?.join("\n") ?? null;

test("Move out leaves the same blank lines from the dialog as from the command, whatever is below (PAT-225)", () => {
  const g = "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]";
  for (const below of ["# Heading", "- A list", "> A quote", "> [!collage]\n> ![[x.jpg]]\n> ![[y.jpg]]"]) {
    const after = `Top.\n\n![[b.jpg]]\n![[c.jpg]]\n\n![[a.jpg]]\n\n${below}`;
    assert.equal(run(`Top.\n\n${g}\n${below}`, 2, 0, "takeOut"), after);
    assert.equal(inBlock(`Top.\n\n${g}\n${below}`, 3, 0, "takeOut"), after);
    // A blank line that is there already is not doubled.
    assert.equal(inBlock(`Top.\n\n${g}\n\n${below}`, 3, 0, "takeOut"), after);
  }
});

test("Split and Move out give the same note from the dialog and from the command, for every picture (PAT-225)", () => {
  const blocks = [
    "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]",
    "![[a.jpg]]\n![[b.jpg]]",
    "![[a.jpg]] ![[b.jpg|Two]]\n![[c.jpg]]![[d.jpg]]",
    "> [!collage-3b|pw:gap=2]- Trip\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]",
    // A header left inside by joining two collages, and callouts that cannot be split.
    "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> [!collage]\n> ![[c.jpg]]\n> ![[d.jpg]]",
    "> [!collage]\n> ![[a.jpg]]\n> Words.\n> ![[b.jpg]]",
  ];
  for (const block of blocks) {
    for (const above of ["", "---\ntags: x\n---\n", "Top.\n\n", "# Heading\n"]) {
      for (const below of ["", "\n# Heading", "\n- A list", "\n\nBelow."]) {
        const text = above + block + below;
        const start = above.split("\n").length - 1;
        const lines = linesOf(text);
        const { startLine, endLine } = readBlockLines(readNote(lines), start, true)!;
        for (let n = 0, at = pictureInBlock(lines, startLine, endLine, n); at; at = pictureInBlock(lines, startLine, endLine, ++n)) {
          for (const action of ["split", "takeOut"] as const) {
            assert.equal(inBlock(text, start, n, action), run(text, at.line, at.index, action), `${action} ${n} in ${JSON.stringify(text)}`);
          }
        }
      }
    }
  }
});

test("a picture the block does not have gets no action, and a note already read is taken as it is (PAT-225)", () => {
  const text = "![[a.jpg]]\n![[b.jpg]]\n\n![[c.jpg]]\n![[d.jpg]]";
  assert.equal(inBlock(text, 0, 2, "split"), null); // c is in the next gallery
  const index = readNote(text);
  assert.deepEqual(applyActionInBlock(index, readBlockLines(index, 3, true)!, 1, "split", ON), linesOf("![[a.jpg]]\n![[b.jpg]]\n\n![[c.jpg]]\n\n![[d.jpg]]"));
});
