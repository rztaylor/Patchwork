// The editor dialog and the settings popover follow their block through edits with followChange; the dialog
// sets its position with startAfterReplace after an edit of its own. The editor's real position mapping is
// used, so these check the same arithmetic the plugin runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ChangeSet } from "@codemirror/state";
import { blockAt, followChange, startAfterReplace } from "../src/core/block.ts";
import { collageToGallery, convertPadding, galleryToCollage } from "../src/core/convert.ts";

const collage = "> [!collage-2a|pw:gap=17]\n> ![[baboon.jpg]]\n> ![[buffalo.jpg]]";

/** Apply one change and follow the block at `pos` through it. */
function follow(doc: string, edit: { from: number; to?: number; insert: string }, pos: number, sameLine = false) {
  const set = ChangeSet.of({ from: edit.from, to: edit.to ?? edit.from, insert: edit.insert }, doc.length);
  const after = doc.slice(0, edit.from) + edit.insert + doc.slice(edit.to ?? edit.from);
  return { after, pos: followChange(doc, pos, after, (p, assoc) => set.mapPos(p, assoc), sameLine) };
}

/** The block at a position, as the dialog reads it. */
function blockAtPos(doc: string, pos: number, sameLine = false) {
  return blockAt(doc.split("\n"), doc.slice(0, pos).split("\n").length - 1, sameLine);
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
  const lines = doc.split("\n");
  const from = lines.slice(0, b.startLine).join("\n").length + (b.startLine ? 1 : 0);
  const next = replacement(b.text);
  const r = follow(doc, { from, to: from + b.text.length, insert: next }, pos, sameLine);
  return { after: r.after, followed: r.pos, pos: startAfterReplace(from, next), prev: lines[b.startLine - 1], nextLine: lines[b.endLine + 1] };
}

test("Convert a collage to a gallery under a paragraph lands on the gallery, after the blank line it adds", () => {
  const doc = `A paragraph right above.\n${collage}\n\nEnd.`;
  const r = ownEdit(doc, doc.indexOf(collage), (t) => {
    const { pre, post } = convertPadding("gallery", "A paragraph right above.", "");
    assert.equal(pre, "\n");
    return pre + collageToGallery(t)! + post;
  });
  const gallery = "![[baboon.jpg]]\n![[buffalo.jpg]]";
  assert.equal(r.after, `A paragraph right above.\n\n${gallery}\n\nEnd.`);
  assert.equal(r.pos, r.after.indexOf(gallery));
  assert.equal(blockAtPos(r.after, r.pos)?.kind, "gallery");
});

test("Convert a gallery straight under a quote to a collage lands on the collage, after the blank line it adds", () => {
  const gallery = "![[a.jpg]]\n![[b.jpg]]";
  const doc = `> A quote.\n${gallery}`;
  const r = ownEdit(doc, doc.indexOf(gallery) + 3, (t) => convertPadding("collage", "> A quote.", undefined).pre + galleryToCollage(t));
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
