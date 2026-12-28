// The editor dialog and the settings popover follow their block through edits with followChange; the dialog
// sets its position with startAfterReplace after an edit of its own. The editor's real position mapping is
// used, so these check the same arithmetic the plugin runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ChangeSet, type ChangeSpec, Text } from "@codemirror/state";
import { blockAt, followChange, followHistory, startAfterReplace } from "../src/core/block.ts";
import { collageToGallery, convertBlock, galleryToCollage } from "../src/core/convert.ts";
import { type DropTarget, dropPicture, dropTargets } from "../src/core/drop.ts";
import { applyActionInBlock } from "../src/core/regroup.ts";
import { textChange } from "../src/core/textChange.ts";
import { readNote } from "./read-note.ts";

const collage = "> [!collage-2a|pw:gap=17]\n> ![[baboon.jpg]]\n> ![[buffalo.jpg]]";

/** Apply one change and follow the block at `pos` through it. */
function follow(doc: string, edit: { from: number; to?: number; insert: string }, pos: number, sameLine = false) {
  const set = ChangeSet.of({ from: edit.from, to: edit.to ?? edit.from, insert: edit.insert }, doc.length);
  const after = doc.slice(0, edit.from) + edit.insert + doc.slice(edit.to ?? edit.from);
  return { after, pos: followChange(readNote(doc), pos, readNote(after), (p, assoc) => set.mapPos(p, assoc), sameLine) };
}

/** The block at a position, as the dialog reads it. */
function blockAtPos(doc: string, pos: number, sameLine = false) {
  return blockAt(readNote(doc), doc.slice(0, pos).split("\n").length - 1, sameLine);
}

test("follows a collage when a line is typed at its very start, which pushes it down", () => {
  const doc = `Top.\n\n${collage}\n\nEnd.`;
  const pos = doc.indexOf(collage);
  const r = follow(doc, { from: pos, insert: "A new paragraph.\n\n" }, pos);
  assert.equal(r.pos, r.after.indexOf(collage));
});

test("follows a collage through text added further above and below it", () => {
  const doc = `Top.\n\n${collage}\n\nEnd.`;
  const pos = doc.indexOf(collage) + 5; // anywhere in the block
  const above = follow(doc, { from: 0, insert: "# Title\n\n" }, pos);
  assert.equal(blockAtPos(above.after, above.pos)?.text, collage);
  const below = follow(doc, { from: doc.length, insert: "\n\nMore." }, pos);
  assert.equal(below.pos, pos);
});

test("follows a gallery of pictures sharing a line, with same-line galleries on", () => {
  const run = "![[a.jpg]] ![[b.jpg]]";
  const doc = `Top.\n\n${run}\n\nEnd.`;
  const pos = doc.indexOf(run);
  const r = follow(doc, { from: pos, insert: "Typed above.\n\n" }, pos, true);
  assert.equal(r.pos, r.after.indexOf(run));
  assert.equal(blockAtPos(r.after, r.pos, true)?.kind, "gallery");
});

test("stays on a collage when the popover rewrites its header", () => {
  const doc = `Top.\n\n${collage}\n\n${collage}`; // an identical copy below
  const pos = doc.indexOf(collage);
  const header = collage.slice(0, collage.indexOf("\n"));
  const r = follow(doc, { from: pos, to: pos + header.length, insert: header.replace("17", "21") }, pos);
  assert.equal(r.pos, pos);
});

/** The dialog's own edit: the block is replaced whole, the follow rule runs, then the dialog sets its position. */
function ownEdit(doc: string, pos: number, replacement: (text: string) => string, sameLine = false) {
  const b = blockAtPos(doc, pos, sameLine)!;
  const from = doc.split("\n").slice(0, b.startLine).join("\n").length + (b.startLine ? 1 : 0);
  const next = replacement(b.text);
  const r = follow(doc, { from, to: from + b.text.length, insert: next }, pos, sameLine);
  return { after: r.after, followed: r.pos, pos: startAfterReplace(from, next) };
}

/** Convert in the dialog: the note is written as `convertBlock` gives it, then the dialog sets its position. */
function convert(doc: string, block: string, from = doc.indexOf(block)) {
  const after = convertBlock(readNote(doc), blockAtPos(doc, from)!)!.join("\n");
  return { after, pos: startAfterReplace(from, after.slice(from)) };
}

test("Convert a collage to a gallery under a paragraph lands on the gallery, after the blank line it adds", () => {
  const r = convert(`A paragraph right above.\n${collage}\n\nEnd.`, collage);
  const gallery = "![[baboon.jpg]]\n![[buffalo.jpg]]";
  assert.equal(r.after, `A paragraph right above.\n\n${gallery}\n\nEnd.`);
  assert.equal(r.pos, r.after.indexOf(gallery));
  assert.equal(blockAtPos(r.after, r.pos)?.kind, "gallery");
});

test("Convert a gallery straight under a quote to a collage lands on the collage, after the blank line it adds", () => {
  const gallery = "![[a.jpg]]\n![[b.jpg]]";
  const r = convert(`> A quote.\n${gallery}`, gallery);
  assert.equal(r.after, `> A quote.\n\n${galleryToCollage(gallery)}`);
  assert.equal(blockAtPos(r.after, r.pos)?.kind, "collage");
  assert.equal(r.after.slice(r.pos).split("\n")[0], "> [!collage]");
});

test("of two identical collages, the dialog stays on the one it edits", () => {
  const doc = `${collage}\n\nBetween.\n\n${collage}`;
  const swap = (t: string) => t.replace("baboon", "TMP").replace("buffalo", "baboon").replace("TMP", "buffalo");
  const first = ownEdit(doc, 0, swap);
  // Following alone takes the untouched copy, since the edited block no longer has the images it had.
  assert.equal(first.followed, first.after.lastIndexOf(collage));
  assert.equal(first.pos, 0);
  assert.equal(blockAtPos(first.after, first.pos)?.text, swap(collage));
  const second = ownEdit(doc, doc.lastIndexOf(collage), swap);
  assert.equal(second.pos, doc.lastIndexOf(collage));
  // Convert of the first copy, which has the second one below it.
  const conv = ownEdit(doc, 0, (t) => collageToGallery(t)! + "\n");
  assert.equal(conv.pos, 0);
  assert.equal(blockAtPos(conv.after, conv.pos)?.kind, "gallery");
});

test("startAfterReplace counts only the blank lines put in front of the block", () => {
  assert.equal(startAfterReplace(10, "![[a.jpg]]"), 10);
  assert.equal(startAfterReplace(10, "\n![[a.jpg]]\n"), 11);
  assert.equal(startAfterReplace(0, "\n\n> [!collage]"), 2);
});

// --- Undo and Redo (PAT-238) ---

/** Undo (or Redo) of the edit that made `was` into `doc`, with a block open at `pos` in `doc`; `edit` when it was not the smallest one. */
function undo(was: string, doc: string, pos: number, edit: ChangeSpec = textChange(was, doc)!, sameLine = false): number | null {
  const set = ChangeSet.of(edit, was.length);
  assert.equal(set.apply(Text.of(was.split("\n"))).toString(), doc);
  const back = set.invert(Text.of(was.split("\n")));
  return followHistory(readNote(doc), pos, readNote(was), (p, assoc) => back.mapPos(p, assoc), sameLine);
}

const twinGallery = "![[baboon.jpg]]\n![[buffalo.jpg]]";
const twinCollage = galleryToCollage(twinGallery);

test("Undo and Redo of Convert stay on the block, with a block of the same pictures above or below it", () => {
  // With these lines around it, Convert adds no blank line, or one above, or one above and below.
  const cases = [
    { mine: twinGallery, copy: twinCollage, around: [["", ""], ["> A quote.\n", ""]] },
    { mine: twinCollage, copy: twinGallery, around: [["", ""], ["A paragraph.\n", "\nText below."]] },
  ];
  for (const { mine, copy, around } of cases) for (const [above, below] of around) {
    for (const doc of [`${copy}\n\n${above}${mine}${below}\n\nEnd.`, `${above}${mine}${below}\n\n${copy}`]) {
      const from = doc.indexOf(above + mine) + above.length;
      const { after, pos } = convert(doc, mine, from);
      assert.equal(undo(doc, after, pos), from, doc);
      // Redo: the same change the other way round.
      assert.equal(undo(after, doc, from), pos, doc);
    }
  }
});

test("Undo and Redo of a collage's Split stay on it, with a collage like its first part above or below", () => {
  const whole = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]\n> ![[d.jpg]]";
  const part = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]";
  for (const doc of [`${part}\n\n${whole}\n\nEnd.`, `${whole}\n\n${part}`]) {
    const from = doc.indexOf(whole);
    const after = applyActionInBlock(readNote(doc), blockAtPos(doc, from)!, 2, "split", { sameLine: false })!.join("\n");
    assert.equal(blockAtPos(after, from)?.text, part);
    assert.equal(undo(doc, after, from), from);
    assert.equal(undo(after, doc, from), from);
  }
});

test("Undo of a block rewritten whole stays on it, with a copy of it as it is now elsewhere", () => {
  const now = twinCollage, was = "> [!collage]\n> ![[buffalo.jpg]]\n> ![[baboon.jpg]]";
  for (const [a, b] of [["", `\n\n${now}`], [`${now}\n\n`, ""]]) {
    const edit = { from: a.length, to: a.length + was.length, insert: now };
    assert.equal(undo(a + was + b, a + now + b, a.length, edit), a.length);
  }
});

test("Undo that puts a block back beside this one stays on this one", () => {
  // Another block, or one just like it, right above it; and right below it.
  for (const back of ["![[x.jpg]]\n![[y.jpg]]", twinGallery]) {
    const above = `${back}\n\n${twinGallery}`;
    assert.equal(undo(above, twinGallery, 0, { from: 0, to: back.length + 2, insert: "" }), back.length + 2);
    const below = `${twinGallery}\n\n${back}`;
    assert.equal(undo(below, twinGallery, 0, { from: twinGallery.length, to: below.length, insert: "" }), 0);
  }
  // Written as the difference between the two texts, the change can start within the block.
  const doc = `Top.\n\n${collage}`, was = `Top.\n\n> [!collage-2a]\n> ![[x.jpg]]\n> ![[y.jpg]]\n\n${collage}`;
  assert.equal(undo(was, doc, doc.indexOf(collage)), was.indexOf(collage));
});

test("Undo of moving a block goes with it, not to a copy that was there all along", () => {
  // The collage, then with settings of its own, was moved from the top of the note to after "Text.".
  for (const now of [twinCollage, twinCollage.replace("]", "|pw:gap=9]")]) {
    const was = `${twinCollage}\n\nText.\n\nMore.\n\n${twinCollage}\n\nEnd.`;
    const doc = `Text.\n\n${now}\n\nMore.\n\n${twinCollage}\n\nEnd.`;
    const move = [{ from: 0, to: twinCollage.length + 2, insert: "" }, { from: was.indexOf("More."), insert: `${now}\n\n` }];
    assert.equal(undo(was, doc, doc.indexOf(now), move), 0);
  }
});

test("Undo of adding the block leaves nothing to edit, whatever is where it was", () => {
  for (const rest of ["![[x.jpg]]\n![[y.jpg]]", twinGallery, "", "Text."]) {
    const above = `${twinGallery}\n\n${rest}`, below = `${rest}\n\n${twinGallery}`;
    assert.equal(undo(rest, above, 0, { from: 0, insert: `${twinGallery}\n\n` }), null, rest);
    assert.equal(undo(rest, below, rest.length + 2, { from: rest.length, insert: `\n\n${twinGallery}` }), null, rest);
  }
});

test("Undo elsewhere in the note, or with no block at the position, only moves the position", () => {
  const was = `Typed.\n\n${twinCollage}\n\n${twinCollage}`, doc = was.slice(8);
  for (const at of [0, twinCollage.length, doc.lastIndexOf(twinCollage)]) assert.equal(undo(was, doc, at), at === twinCollage.length ? 8 : at + 8);
  assert.equal(undo("Typed. Text.", "Text.", 0), 0);
});

test("Undo follows a gallery of pictures sharing a line, with same-line galleries on", () => {
  const was = "![[b.jpg]] ![[a.jpg]]\n\n![[a.jpg]] ![[b.jpg]]", doc = "![[a.jpg]] ![[b.jpg]]\n\n![[a.jpg]] ![[b.jpg]]";
  assert.equal(undo(was, doc, 0, undefined, true), 0);
});

/** The note after dragging its first picture into the gallery whose line `into` is, or on its own to line `into`: one change over everything it passes. */
function drag(note: string, picture: string, kind: DropTarget["kind"], into: string): string {
  const index = readNote(note), g = { sameLine: false };
  const at = { line: index.lines.indexOf(picture), index: 0 }, line = index.lines.indexOf(into);
  const target = dropTargets(index, at, g).find((t) => t.kind === kind && t.line === line);
  assert.ok(target, `${picture} can be dropped at ${into}`);
  return dropPicture(index, at, g, target)!.lines.join("\n");
}

const single = "![[p.jpg]]", lower = "![[c.jpg]]\n![[d.jpg]]";

test("Undo of a drag into this gallery from above another one stays on this one", () => {
  const was = `${single}\n\n${twinGallery}\n\n${lower}\n\nEnd.`;
  const doc = drag(was, single, "gap", "![[c.jpg]]");
  assert.equal(undo(was, doc, doc.indexOf(single)), was.indexOf(lower));
  assert.equal(undo(was, doc, doc.indexOf(twinGallery)), was.indexOf(twinGallery));
  // Redo puts the picture back in.
  assert.equal(undo(doc, was, was.indexOf(lower)), doc.indexOf(single));
  assert.equal(undo(doc, was, was.indexOf(twinGallery)), doc.indexOf(twinGallery));
});

test("Undo of a drag past two collages of the same pictures keeps to the one with this one's header", () => {
  const second = twinCollage.replace("collage]", "collage-2b]");
  // Also two that are alike in full: they keep their order.
  for (const [a, b] of [[twinCollage, second], [second, twinCollage], [second, second]]) {
    const was = `${single}\n\n${a}\n\n${b}\n\nEnd.\n\nMore.`, doc = drag(was, single, "line", "More.");
    assert.equal(undo(was, doc, doc.lastIndexOf(b)), was.lastIndexOf(b));
    assert.equal(undo(was, doc, doc.indexOf(a)), was.indexOf(a));
    assert.equal(undo(doc, was, was.lastIndexOf(b)), doc.lastIndexOf(b));
  }
});

test("Undo of a drag from one gallery into another stays on the gallery it is open on", () => {
  const was = `![[p.jpg]]\n${twinGallery}\n\n${lower}\n\nEnd.`, doc = drag(was, single, "gap", "![[c.jpg]]");
  assert.equal(doc, `${twinGallery}\n\n![[p.jpg]]\n${lower}\n\nEnd.`);
  assert.equal(undo(was, doc, doc.indexOf(single)), was.indexOf(lower));
  assert.equal(undo(was, doc, 0), 0);
  assert.equal(undo(doc, was, was.indexOf(lower)), doc.indexOf(single));
  assert.equal(undo(doc, was, 0), 0);
});

test("Undo of a drag between galleries that share pictures goes by their order", () => {
  const upper = "![[p.jpg]]\n![[a.jpg]]\n![[b.jpg]]", below = "![[a.jpg]]\n![[b.jpg]]\n![[c.jpg]]";
  const was = `${upper}\n\nText.\n\n${below}`, doc = `![[a.jpg]]\n![[b.jpg]]\n\nText.\n\n![[p.jpg]]\n${below}`;
  assert.equal(undo(was, doc, doc.indexOf(single)), was.lastIndexOf(below));
  assert.equal(undo(was, doc, 0), 0);
});

test("Undo leaves nothing to edit where it cannot be told which of two galleries this one is", () => {
  // One a.jpg of four is back with the single one: two galleries now hold only pictures this one had.
  const a = "![[a.jpg]]";
  assert.equal(undo(`${a}\n${a}\n\n![[c.jpg]]\n${a}\n${a}`, `${a}\n\n![[c.jpg]]\n${a}\n${a}\n${a}`, a.length + 2), null);
  // The upper gallery looks like the lower one did, but the galleries need not have changed places.
  const ab = `${a}\n![[b.jpg]]`, between = "![[x.jpg]]\n![[y.jpg]]";
  assert.equal(undo(`![[d.jpg]]\n${ab}\n\n${between}\n\n${ab}`, `${ab}\n\n${between}\n\n${ab}\n![[d.jpg]]`, 0), null);
});

test("Undo of replacing a picture stays on the block", () => {
  const was = "![[a.jpg]]\n![[b.jpg]]", doc = "![[a.jpg]]\n![[c.jpg]]";
  assert.equal(undo(was, doc, 0, { from: 0, to: was.length, insert: doc }), 0);
});
