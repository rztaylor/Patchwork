// Where the pictures the editor dialog drew are in the block now, and a picture held on to while a file
// picker is open, which outlives the drawing it was opened from.
import { test } from "node:test";
import assert from "node:assert/strict";
import { drawnPictures } from "../src/core/drawnPictures.ts";

const all = (p: ReturnType<typeof drawnPictures>, n: number) => Array.from({ length: n }, (_, i) => p.at(i));

test("pictures just drawn are where they were drawn, and there are no others", () => {
  const p = drawnPictures();
  p.draw(3);
  assert.deepEqual(all(p, 4), [0, 1, 2, null]);
  assert.equal(p.lost, false);
});

test("a number drawn is followed through one change after another until the next drawing", () => {
  const p = drawnPictures();
  p.draw(2);
  p.follow([1, 2]);
  p.follow([0, 2, 3]);
  assert.deepEqual(all(p, 2), [2, 3]);
  p.draw(4);
  assert.deepEqual(all(p, 4), [0, 1, 2, 3]);
});

test("a picture that could not be told stays unknown, and all of them unknown is a lost block", () => {
  const p = drawnPictures();
  p.draw(2);
  p.follow([null, 0]);
  assert.deepEqual(all(p, 2), [null, 0]);
  assert.equal(p.lost, false);
  p.follow([null]);
  assert.deepEqual(all(p, 2), [null, null]);
  assert.equal(p.lost, true);
  p.follow([0, 1]);
  assert.equal(p.lost, true);
});

test("an empty draft is not a lost block", () => {
  const p = drawnPictures();
  p.draw(0);
  assert.equal(p.lost, false);
});

test("a picture held on to is followed across redraws: Replace with its file picker still open", () => {
  const p = drawnPictures();
  p.draw(3);
  const picked = p.hold(1);
  assert.equal(picked(), 1);
  p.follow([1, 2, 3]); // a picture put in front
  p.draw(4);
  assert.equal(p.at(1), 1); // another picture has that number now
  assert.equal(picked(), 2);
  p.follow([0, 1, null, 2]);
  p.draw(3);
  assert.equal(picked(), null);
});

test("a picture held on to starts from where it is, not from the number it was drawn with", () => {
  const p = drawnPictures();
  p.draw(2);
  p.follow([1, 2]);
  assert.equal(p.hold(0)(), 1);
  p.follow([null, null, 0]);
  assert.equal(p.hold(0)(), null);
});

test("letting go of the drawing keeps a held picture; letting go of everything does not", () => {
  const p = drawnPictures();
  p.draw(2);
  const picked = p.hold(1);
  p.outdate();
  assert.deepEqual(all(p, 2), [null, null]);
  assert.equal(picked(), 1);
  p.draw(2);
  p.forget();
  assert.equal(p.lost, true);
  assert.equal(picked(), null);
});
