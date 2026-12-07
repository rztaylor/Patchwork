import test from "node:test";
import assert from "node:assert/strict";
import { gridStep, groupAfterAnchor, pictureName, spanIndexAt } from "../src/core/keyboard.ts";

test("gridStep: arrows move within a row and between rows of a grid", () => {
  // 10 items, 4 per row: 0 1 2 3 / 4 5 6 7 / 8 9
  assert.equal(gridStep(1, "ArrowRight", 10, 4), 2);
  assert.equal(gridStep(1, "ArrowLeft", 10, 4), 0);
  assert.equal(gridStep(1, "ArrowDown", 10, 4), 5);
  assert.equal(gridStep(5, "ArrowUp", 10, 4), 1);
  assert.equal(gridStep(5, "Home", 10, 4), 0);
  assert.equal(gridStep(5, "End", 10, 4), 9);
});

test("gridStep: right and left run on across row ends", () => {
  assert.equal(gridStep(3, "ArrowRight", 10, 4), 4);
  assert.equal(gridStep(4, "ArrowLeft", 10, 4), 3);
});

test("gridStep: stops at the edges instead of wrapping", () => {
  assert.equal(gridStep(0, "ArrowLeft", 10, 4), 0);
  assert.equal(gridStep(9, "ArrowRight", 10, 4), 9);
  assert.equal(gridStep(2, "ArrowUp", 10, 4), 2);
  assert.equal(gridStep(9, "ArrowDown", 10, 4), 9);
});

test("gridStep: down into a short last row lands on its last item", () => {
  assert.equal(gridStep(7, "ArrowDown", 10, 4), 9);
  assert.equal(gridStep(4, "ArrowDown", 10, 4), 8);
});

test("gridStep: other keys are not grid moves", () => {
  assert.equal(gridStep(1, "Enter", 10, 4), null);
  assert.equal(gridStep(1, "a", 10, 4), null);
});

test("gridStep: down and up land exactly on the last and first items", () => {
  // 10 items, 4 per row: 0 1 2 3 / 4 5 6 7 / 8 9
  assert.equal(gridStep(5, "ArrowDown", 10, 4), 9);
  assert.equal(gridStep(4, "ArrowUp", 10, 4), 0);
  assert.equal(gridStep(7, "ArrowUp", 10, 4), 3);
  // 8 items, a full last row: down from the row above lands on the very last item.
  assert.equal(gridStep(3, "ArrowDown", 8, 4), 7);
});

test("gridStep: an empty grid has no moves; a column count below 1 counts as one column", () => {
  assert.equal(gridStep(0, "ArrowRight", 0, 4), null);
  assert.equal(gridStep(2, "ArrowDown", 5, 0), 3);
  assert.equal(gridStep(2, "ArrowUp", 5, -3), 1);
  assert.equal(gridStep(1, "ArrowDown", 6, 2.9), 3); // a fractional count is rounded down
});

test("spanIndexAt: the picture under the cursor, else the one before it", () => {
  const spans = [{ from: 0, to: 10 }, { from: 11, to: 20 }, { from: 22, to: 30 }];
  assert.equal(spanIndexAt(spans, 0), 0);
  assert.equal(spanIndexAt(spans, 11), 1); // the first character of a picture's embed is on it
  assert.equal(spanIndexAt(spans, 15), 1);
  assert.equal(spanIndexAt(spans, 20), 1);
  assert.equal(spanIndexAt(spans, 21), 1);
  assert.equal(spanIndexAt(spans, 40), 2);
});

test("spanIndexAt: before the first picture (a collage header) is the first", () => {
  assert.equal(spanIndexAt([{ from: 12, to: 20 }, { from: 21, to: 30 }], 3), 0);
  assert.equal(spanIndexAt([], 3), 0);
});

test("pictureName: the caption, else the file name", () => {
  assert.equal(pictureName("Sunset over the dunes|pw:focus=50,20", "images/peru/oasis.jpg"), "Sunset over the dunes");
  assert.equal(pictureName("pw:focus=50,20", "images/peru/oasis.jpg"), "oasis.jpg");
  assert.equal(pictureName(null, "app://local/vault/images/a%20b.jpg?1712"), "a b.jpg");
  assert.equal(pictureName("", "a.jpg"), "a.jpg");
});

test("pictureName: an alt that is only the file name is not a caption", () => {
  assert.equal(pictureName("oasis.jpg", "images/peru/oasis.jpg"), "oasis.jpg");
  assert.equal(pictureName("images/peru/oasis.jpg", "images/peru/oasis.jpg"), "oasis.jpg");
});

test("pictureName: a name that cannot be decoded is kept as written", () => {
  assert.equal(pictureName(null, "bad%E0name.jpg"), "bad%E0name.jpg");
  assert.equal(pictureName(null, ""), "");
});

test("groupAfterAnchor: a group's items follow the last anchor item", () => {
  const items = ["undo", "slot1", "slot2", "slot2x", "add", "tray", "shape", "caption", "done"];
  const group = (t: string) => t === "shape" || t === "caption";
  const anchor = (t: string) => t.startsWith("slot2");
  assert.deepEqual(groupAfterAnchor(items, group, anchor),
    ["undo", "slot1", "slot2", "slot2x", "shape", "caption", "add", "tray", "done"]);
});

test("groupAfterAnchor: an anchor first in the order still pulls the group up behind it", () => {
  assert.deepEqual(groupAfterAnchor(["anchor", "b", "g"], (t) => t === "g", (t) => t === "anchor"), ["anchor", "g", "b"]);
});

test("groupAfterAnchor: no anchor or no group leaves the order alone", () => {
  const items = ["a", "b", "c"];
  assert.deepEqual(groupAfterAnchor(items, (t) => t === "c", () => false), items);
  assert.deepEqual(groupAfterAnchor(items, () => false, (t) => t === "a"), items);
});
