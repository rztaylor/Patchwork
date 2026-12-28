// Where the pictures of an open block are after the note changed from outside the dialog: found only when
// that is certain, so a waiting change is never written to another picture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { followPicture, followPictures, selectedAfterUndo } from "../src/core/followPictures.ts";
import { findEmbedSpans } from "../src/core/embed.ts";
import { setParamOnEmbed } from "../src/core/embedEdit.ts";

const [a, b, c, x] = ["a", "b", "c", "x"].map((n) => `![[${n}.jpg]]`);
const gallery = (...e: string[]) => e.join("\n");

/** Follow the pictures of `was` to `now`, each the only gallery between the same lines of text unless given whole. */
function follow(was: string, now: string, around = (block: string) => `Top.\n\n${block}\n\nEnd.`) {
  const [before, after] = [around(was), around(now)];
  const range = (text: string, block: string) => ({ from: text.indexOf(block), to: text.indexOf(block) + block.length });
  return followPictures(before, range(before, was), after, range(after, now));
}

test("a change to another part of the note leaves every picture where it was, copies too", () => {
  const block = gallery(a, b, a);
  const before = `Top.\n\n${block}\n\nEnd.`;
  const after = `Top, with more text.\n\n${block}\n\nAnother end.`;
  const from = after.indexOf(block);
  assert.deepEqual(followPictures(before, { from: 6, to: 6 + block.length }, after, { from, to: from + block.length }), [0, 1, 2]);
});

test("a picture put in or taken out earlier moves the ones after it", () => {
  assert.deepEqual(follow(gallery(a, b, c), gallery(x, a, b, c)), [1, 2, 3]);
  assert.deepEqual(follow(gallery(a, b, c), gallery(a, x, b, c)), [0, 2, 3]);
  assert.deepEqual(follow(gallery(a, b, c), gallery(b, c)), [null, 0, 1]);
  assert.deepEqual(follow(gallery(a, b, c), gallery(c, a, b)), [1, 2, 0]);
});

test("a picture whose own settings changed is still that picture while the note shows its file once", () => {
  assert.deepEqual(follow(gallery(a, b), gallery(x, "![[a.jpg|A caption|pw:crop=1:1]]", b)), [1, 2]);
});

test("a picture replaced by another file is gone", () => {
  assert.deepEqual(follow(gallery(a, b), gallery(x, b)), [null, 1]);
});

test("copies of a file: one more or one fewer leaves it uncertain which is which", () => {
  assert.deepEqual(follow(gallery(a, a, b), gallery(a, a, a, b)), [null, null, 3]);
  assert.deepEqual(follow(gallery(a, a, b), gallery(a, b)), [null, null, 1]);
  assert.deepEqual(follow(gallery(a, b, a), gallery(b, a)), [null, 0, null]);
});

test("copies of a file keep their order while nothing between them changed", () => {
  assert.deepEqual(follow(gallery(a, b, a, c), gallery(x, a, b, a, c)), [1, 2, 3, 4]);
  assert.deepEqual(follow(gallery(a, b, a, c), gallery(a, b, a, x, c)), [0, 1, 2, 4]);
});

test("copies of a file are not followed when what is between them changed, or their settings did", () => {
  // The first copy may have gone to the end, or b to the front.
  assert.deepEqual(follow(gallery(a, b, a), gallery(b, a, a)), [null, 0, null]);
  assert.deepEqual(follow(gallery(a, b, a), gallery(a, x, b, a)), [null, 2, null]);
  // Two copies with captions of their own that changed places.
  const [one, two] = ["![[a.jpg|One]]", "![[a.jpg|Two]]"];
  assert.deepEqual(follow(gallery(one, two, b), gallery(two, one, b)), [null, null, 2]);
  assert.deepEqual(follow(gallery(a, a), gallery("![[a.jpg|One]]", a)), [null, null]);
});

test("a copy elsewhere in the note counts: the block may be gone and a like one in its place", () => {
  const first = gallery(a, b), second = gallery(a, c);
  const before = `${first}\n\n${second}`;
  assert.deepEqual(followPictures(before, { from: 0, to: first.length }, second, { from: 0, to: second.length }), [null, null]);
  // Both still there: each block's own copy is told from the other's.
  const after = `${x}\n${first}\n\n${second}`;
  const at = after.indexOf(second), was = before.indexOf(second);
  assert.deepEqual(followPictures(before, { from: was, to: was + second.length }, after, { from: at, to: at + second.length }), [0, 1]);
});

test("a picture that left the block is not followed out of it", () => {
  const block = gallery(a, b, c), rest = gallery(b, c);
  const after = `${rest}\n\nText.\n\n${a}`;
  assert.deepEqual(followPictures(block, { from: 0, to: block.length }, after, { from: 0, to: rest.length }), [null, 0, 1]);
  const above = `${a}\n\nText.\n\n${rest}`;
  assert.deepEqual(followPictures(block, { from: 0, to: block.length }, above, { from: above.indexOf(rest), to: above.length }), [null, 0, 1]);
});

test("with the block gone no picture is found", () => {
  assert.deepEqual(followPictures(gallery(a, b), { from: 0, to: gallery(a, b).length }, "Text.", null), [null, null]);
});

test("links are compared as the file they name, so an encoded one is the same picture", () => {
  assert.deepEqual(follow(gallery("![](my%20cat.jpg)", b), gallery(x, "![[my cat.jpg]]", b)), [1, 2]);
});

test("a waiting focus point goes to the picture it was moved on, or nowhere", () => {
  const write = (was: string, now: string, i: number) => {
    const at = follow(was, now)[i];
    return at === null ? now : setParamOnEmbed(now, at, "focus", "20,30");
  };
  assert.equal(write(gallery(a, b), gallery(x, a, b), 1), gallery(x, a, "![[b.jpg|pw:focus=20,30]]"));
  assert.equal(write(gallery(a, a, b), gallery(a, a, a, b), 1), gallery(a, a, a, b));
});

test("two links that may name one file count as copies: one may have been rewritten to the other", () => {
  // The second was taken out and the first got its full path: the one left is the first.
  assert.deepEqual(follow(gallery("![[a.jpg|One]]", "![[img/a.jpg|Two]]"), gallery("![[img/a.jpg|One]]", b)), [null, null]);
  assert.deepEqual(follow(gallery("![[A.jpg|One]]", "![[a.jpg|Two]]"), gallery("![[a.jpg|One]]", b)), [null, null]);
  // Files of one name in two folders are still told apart while nothing about them changed.
  assert.deepEqual(follow(gallery("![[x/a.jpg]]", "![[y/a.jpg]]"), gallery(b, "![[x/a.jpg]]", "![[y/a.jpg]]")), [1, 2]);
  assert.deepEqual(follow(gallery("![[x/a.jpg]]", b), gallery("![[y/a.jpg]]", b)), [null, 1]);
});

test("the settings of what is between two copies count, not only its file: they show a turned-round gallery", () => {
  const [one, two] = ["![[b.jpg|One]]", "![[b.jpg|Two]]"];
  // The same files in the same order, but the first copy of a is now the last.
  assert.deepEqual(follow(gallery(a, one, a, two, a), gallery(a, two, a, one, a)), [null, null, null, null, null]);
});

test("after Undo the selected picture stays selected where it went, or in its place if only it changed", () => {
  const after = (i: number, sure: number | null, was: string, now: string) => selectedAfterUndo(i, sure, findEmbedSpans(was), findEmbedSpans(now));
  assert.equal(after(1, 2, gallery(a, b), gallery(c, a, b)), 2);
  assert.equal(after(1, 0, gallery(a, b), gallery(b, a)), 0);
  assert.equal(after(1, null, gallery(a, "![[a.jpg|Two]]"), gallery("![[a.jpg#invert]]", a)), 1); // a caption on one of two copies
  assert.equal(after(1, null, gallery(a, b, c), gallery(a, x, c)), 1); // a Replace undone
  assert.equal(after(1, null, gallery(a, b, c), gallery(c, x, a)), null);
  assert.equal(after(1, null, gallery(a, b), gallery(a)), null);
  assert.equal(after(0, null, gallery(a, b), gallery(x, a, b)), null);
});

/** Where the picture `picture` (its first copy) of `before` is in `after`: the text from there on, or null if it cannot be told. */
function followOne(before: string, picture: string, after: string, undone = false): string | null {
  const from = before.indexOf(picture);
  const now = followPicture(before, { from, to: from + picture.length }, after, undone);
  return now && after.slice(now.from, now.to);
}

test("the Picture dialog's picture is followed itself, never what comes to stand where it was (PAT-269)", () => {
  const note = `Text\n\n${a}\n\nEnd`;
  // A picture or text put just above or below, or on the same place, by a sync.
  assert.equal(followOne(note, a, `Text\n\n${b}\n\n${a}\n\nEnd`), a);
  assert.equal(followOne(note, a, `Text\n\n${a}\n\n${b}\n\nEnd`), a);
  assert.equal(followOne(note, a, `Text\n\nA new line.\n\n${a}\n\nEnd`), a);
  assert.equal(followOne(note, a, `New top\n\n${a}\n\nNew end`), a);
  // Swapped with the one below, or moved to the end.
  assert.equal(followOne(`${a}\n\n${b}`, a, `${b}\n\n${a}`), a);
  assert.equal(followOne(`${a}\n\n${b}\n\nEnd`, a, `${b}\n\nEnd\n\n${a}`), a);
  // Its caption or settings changed elsewhere: still that picture.
  assert.equal(followOne(note, a, `${b}\n\n![[a.jpg|Dusk]]`), "![[a.jpg|Dusk]]");
  // Gone, or replaced by another: none, and not the one in its place.
  assert.equal(followOne(note, a, "Text\n\nEnd"), null);
  assert.equal(followOne(note, a, `Text\n\n${b}\n\nEnd`), null);
  // One of two copies: only while everything between them is as it was.
  assert.equal(followPicture(`${a}\n\n${b}\n\n${a}`, { from: 24, to: 34 }, `x\n\n${a}\n\n${b}\n\n${a}`, false)?.from, 27);
  assert.equal(followOne(`${a}\n\n${a}`, a, `${a}\n\n${a}\n\n${a}`), null);
  // Not told where no picture is.
  assert.equal(followPicture(note, { from: 0, to: 4 }, note, false), null);
});

test("after Undo the Picture dialog's picture may have another file, but only where every other picture stayed (PAT-269)", () => {
  // Undoing a Replace, and undoing a move past another picture.
  assert.equal(followOne(`${b}\n\n${x}\n\n${c}`, x, `${b}\n\n${a}\n\n${c}`, true), a);
  assert.equal(followOne(`${b}\n\n${x}`, x, `${b}\n\n${a}`), null);
  assert.equal(followOne(`${a}\n\n${b}\n\nText`, a, `${b}\n\nText\n\n${a}`, true), a);
  // Undoing what put it there: gone.
  assert.equal(followOne(`${b}\n\n${a}`, a, b, true), null);
});
