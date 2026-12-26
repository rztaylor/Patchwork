import test from "node:test";
import assert from "node:assert/strict";
import {
  addEmbeds, altArrow, applyRearrange, canRemove, dropAccepted, dropRearrange, GAP_REACH, gapOf, keepIndex, layoutLockFor, MIN_IMAGES, placeEmbeds, probePoints, removePicture, replacing, tapSlot, trayDrop,
  type Side,
} from "../src/core/arrange.ts";
import { findEmbedSpans } from "../src/core/params.ts";

const gallery = (n: number) => Array.from({ length: n }, (_, i) => `![[p${i}.jpg]]`).join("\n");
const order = (text: string) => findEmbedSpans(text).map((s) => Number(/p(\d+)/.exec(s.text)![1]));
const SIDES: Side[] = ["before", "after"];
const templates: Record<string, number> = { "3a": 3, "3b": 3, "4a": 4 };
const countOf = (id: string) => templates[id];

test("a drop lands in the gap before or after the slot under the pointer", () => {
  assert.equal(gapOf(2, "before"), 2);
  assert.equal(gapOf(2, "after"), 3);
  assert.equal(gapOf(2, undefined), 2);
});

test("in a gallery a dragged picture ends up in the gap the marker showed, for every slot and side", () => {
  for (const n of [2, 3, 5]) {
    for (let from = 0; from < n; from++) {
      for (let slot = 0; slot < n; slot++) {
        for (const side of SIDES) {
          const change = dropRearrange("gallery", from, slot, side, n);
          const gap = gapOf(slot, side);
          const beside = gap === from || gap === from + 1;
          assert.equal(change === null, beside, `n=${n} from=${from} slot=${slot} ${side}`);
          if (!change) continue;
          const after = order(applyRearrange(gallery(n), change, null));
          // The picture sits between the pictures on either side of that gap, and the others keep their order.
          const at = after.indexOf(from);
          const left = gap - 1, right = gap;
          if (left >= 0 && left !== from) assert.equal(after[at - 1], left, `left of ${from}`);
          if (right < n && right !== from) assert.equal(after[at + 1], right, `right of ${from}`);
          assert.deepEqual(after.filter((p) => p !== from), order(gallery(n)).filter((p) => p !== from));
        }
      }
    }
  }
});

test("the drop marker shows a gap exactly when dropping there changes the gallery, for every slot", () => {
  for (const n of [2, 3, 4, 6]) {
    const text = gallery(n);
    for (let from = 0; from < n; from++) {
      for (let slot = 0; slot < n; slot++) {
        for (const side of SIDES) {
          const shown = dropAccepted(from, slot, side, n);
          const change = dropRearrange("gallery", from, slot, side, n);
          const changes = change !== null && applyRearrange(text, change, null) !== text;
          assert.equal(shown, changes, `n=${n} from=${from} slot=${slot} ${side}`);
        }
      }
      // A picture from the tray is added in any gap.
      for (let slot = 0; slot < n; slot++) for (const side of SIDES) assert.equal(dropAccepted(undefined, slot, side, n), true);
    }
  }
});

test("in a collage a dropped picture swaps with the one it is dropped on, never with itself", () => {
  for (let from = 0; from < 4; from++) {
    for (let slot = 0; slot < 4; slot++) {
      const change = dropRearrange("collage", from, slot, undefined, 4);
      if (from === slot) { assert.equal(change, null); continue; }
      assert.deepEqual(change, { op: "swap", a: from, b: slot });
      const after = order(applyRearrange(gallery(4), change!, null));
      assert.equal(after[slot], from);
      assert.equal(after[from], slot);
    }
  }
});

test("a drop with an index out of range does nothing", () => {
  assert.equal(dropRearrange("gallery", 3, 0, "before", 3), null);
  assert.equal(dropRearrange("gallery", 0, 3, "before", 3), null);
  assert.equal(dropRearrange("collage", -1, 1, undefined, 3), null);
  assert.equal(dropRearrange("collage", 0, 5, undefined, 3), null);
  assert.equal(dropRearrange("collage", 3, 0, undefined, 3), null);
  assert.equal(dropRearrange("collage", 1, -1, undefined, 3), null);
  assert.equal(dropRearrange("collage", 1, 3, undefined, 3), null);
});

test("a tray image dropped on a collage cell replaces it; on a gallery it goes into the marked gap", () => {
  assert.deepEqual(trayDrop("collage", 2, undefined), { op: "replace", index: 2 });
  assert.deepEqual(trayDrop("gallery", 2, "before"), { op: "insert", gap: 2 });
  assert.deepEqual(trayDrop("gallery", 2, "after"), { op: "insert", gap: 3 });
});

test("tap selects, tap again deselects, tap another selects it and never swaps", () => {
  assert.equal(tapSlot(null, 0), 0);
  assert.equal(tapSlot(0, 0), null);
  assert.equal(tapSlot(0, 3), 3);
  assert.equal(tapSlot(3, 0), 0);
});

test("Alt+Arrow swaps in a collage, moves in a gallery, and the selection follows the picture", () => {
  assert.deepEqual(altArrow("collage", 1, 1, 3), { selected: 2, change: { op: "swap", a: 1, b: 2 } });
  assert.deepEqual(altArrow("gallery", 1, -1, 3), { selected: 0, change: { op: "move", from: 1, to: 0 } });
  // At either end, or with nothing selected, nothing happens.
  assert.equal(altArrow("gallery", 0, -1, 3), null);
  assert.equal(altArrow("collage", 2, 1, 3), null);
  assert.equal(altArrow("gallery", null, 1, 3), null);
  assert.equal(altArrow("gallery", 3, -1, 3), null, "a stale selection");
  // Following the selection keeps the same picture selected.
  let text = gallery(4);
  let selected = 0;
  for (let k = 0; k < 3; k++) {
    const step = altArrow("gallery", selected, 1, 4)!;
    text = applyRearrange(text, step.change, null);
    selected = step.selected;
    assert.equal(order(text)[selected], 0);
  }
  assert.equal(altArrow("gallery", selected, 1, 4), null);
});

test("a selection is kept only while its picture is still there", () => {
  assert.equal(keepIndex(2, 3), 2);
  assert.equal(keepIndex(0, 3), 0);
  assert.equal(keepIndex(-1, 3), null);
  assert.equal(keepIndex(3, 3), null);
  assert.equal(keepIndex(0, 0), null);
  assert.equal(keepIndex(null, 3), null);
});

test("a picture in the note is removed down to the minimum; a new block may shrink to nothing", () => {
  assert.equal(MIN_IMAGES, 2);
  assert.equal(canRemove(3, false), true);
  assert.equal(canRemove(MIN_IMAGES, false), false);
  assert.equal(canRemove(MIN_IMAGES, true), true);
  assert.equal(canRemove(1, true), true);
});

test("removing a picture switches a collage whose layout no longer fits to Auto, in the same rewrite", () => {
  const collage = "> [!collage-4a]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]\n> ![[d.jpg]]";
  assert.equal(removePicture(collage, 1, countOf), "> [!collage]\n> ![[a.jpg]]\n> ![[c.jpg]]\n> ![[d.jpg]]");
  // A gallery has no header to fit.
  assert.equal(removePicture(gallery(3), 0, countOf), "![[p1.jpg]]\n![[p2.jpg]]");
});

test("new images replace the chosen picture and the rest are appended; with none chosen all are appended", () => {
  const collage = "> [!collage-3a]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]";
  // One image over a slot: same count, the layout stays.
  assert.equal(addEmbeds(collage, ["![[x.jpg]]"], 1, countOf, null), "> [!collage-3a]\n> ![[a.jpg]]\n> ![[x.jpg]]\n> ![[c.jpg]]");
  // Three over a slot: one replaces it, two go at the end, and the 3-picture layout becomes Auto.
  assert.equal(addEmbeds(collage, ["![[x.jpg]]", "![[y.jpg]]", "![[z.jpg]]"], 0, countOf, null),
    "> [!collage]\n> ![[x.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]\n> ![[y.jpg]]\n> ![[z.jpg]]");
  // None chosen: appended.
  assert.equal(addEmbeds(gallery(2), ["![[x.jpg]]", "![[y.jpg]]"], null, countOf, null), "![[p0.jpg]]\n![[p1.jpg]]\n![[x.jpg]]\n![[y.jpg]]");
  // Nothing to add: unchanged.
  assert.equal(addEmbeds(collage, [], 0, countOf, { id: "3b", aspect: 1.5 }), collage);
});

test("a picture dropped on a gallery picture is added in the gap and never replaces it, from the tray or as a file", () => {
  // The second of three, by its left half and by its right half.
  assert.equal(placeEmbeds(gallery(3), ["![[x.jpg]]"], trayDrop("gallery", 1, "before"), countOf, null), "![[p0.jpg]]\n![[x.jpg]]\n![[p1.jpg]]\n![[p2.jpg]]");
  assert.equal(placeEmbeds(gallery(3), ["![[x.jpg]]"], trayDrop("gallery", 1, "after"), countOf, null), "![[p0.jpg]]\n![[p1.jpg]]\n![[x.jpg]]\n![[p2.jpg]]");
  // Several files stay together, in their order.
  assert.equal(placeEmbeds(gallery(2), ["![[x.jpg]]", "![[y.jpg]]", "![[z.jpg]]"], trayDrop("gallery", 0, "after"), countOf, null),
    "![[p0.jpg]]\n![[x.jpg]]\n![[y.jpg]]\n![[z.jpg]]\n![[p1.jpg]]");
  assert.equal(placeEmbeds(gallery(2), ["![[x.jpg]]", "![[y.jpg]]"], trayDrop("gallery", 1, "after"), countOf, null), "![[p0.jpg]]\n![[p1.jpg]]\n![[x.jpg]]\n![[y.jpg]]");
  // Every picture is still there, wherever the drop was.
  for (let slot = 0; slot < 3; slot++) for (const side of SIDES) {
    const after = placeEmbeds(gallery(3), ["![[x.jpg]]", "![[y.jpg]]"], trayDrop("gallery", slot, side), countOf, null);
    assert.equal(findEmbedSpans(after).length, 5);
    for (let i = 0; i < 3; i++) assert.ok(after.includes(`![[p${i}.jpg]]`), `p${i} kept at ${slot} ${side}`);
  }
  // A gap before the first is the first: the files keep their order.
  assert.equal(placeEmbeds(gallery(2), ["![[x.jpg]]", "![[y.jpg]]"], { op: "insert", gap: -3 }, countOf, null), "![[x.jpg]]\n![[y.jpg]]\n![[p0.jpg]]\n![[p1.jpg]]");
  // Nothing to add: unchanged.
  assert.equal(placeEmbeds(gallery(3), [], trayDrop("gallery", 1, "before"), countOf, null), gallery(3));
});

test("a drop looks for a picture at the pointer first, then a gap's reach to each side", () => {
  assert.deepEqual(probePoints(100, 50, GAP_REACH), [[100, 50], [100 - GAP_REACH, 50], [100 + GAP_REACH, 50], [100, 50 - GAP_REACH], [100, 50 + GAP_REACH]]);
  assert.deepEqual(probePoints(100, 50, 5), [[100, 50], [95, 50], [105, 50], [100, 45], [100, 55]]);
  // A collage's cells are dropped onto, so only the point itself counts.
  assert.deepEqual(probePoints(100, 50, 0), [[100, 50]]);
  assert.deepEqual(probePoints(100, 50, -1), [[100, 50]]);
});

test("a picture dropped on a collage cell replaces it; dropped beside the pictures it is added at the end", () => {
  const collage = "> [!collage-3a]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]";
  assert.equal(placeEmbeds(collage, ["![[x.jpg]]"], trayDrop("collage", 1, undefined), countOf, null), "> [!collage-3a]\n> ![[a.jpg]]\n> ![[x.jpg]]\n> ![[c.jpg]]");
  // Several on one cell: the first takes the cell, the rest go at the end, and the layout no longer fits.
  assert.equal(placeEmbeds(collage, ["![[x.jpg]]", "![[y.jpg]]"], trayDrop("collage", 0, "after"), countOf, null),
    "> [!collage]\n> ![[x.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]\n> ![[y.jpg]]");
  // An Auto collage is locked when a cell is replaced, as with addEmbeds.
  const auto = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]";
  assert.equal(placeEmbeds(auto, ["![[x.jpg]]"], trayDrop("collage", 1, undefined), countOf, { id: "3b", aspect: 1.25 }),
    "> [!collage-3b|pw:aspect=1.25]\n> ![[a.jpg]]\n> ![[x.jpg]]\n> ![[c.jpg]]");
  // No place: at the end, in either kind.
  assert.equal(placeEmbeds(collage, ["![[x.jpg]]"], null, countOf, null), "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]\n> ![[x.jpg]]");
  assert.equal(placeEmbeds(gallery(2), ["![[x.jpg]]"], null, countOf, null), "![[p0.jpg]]\n![[p1.jpg]]\n![[x.jpg]]");
  // A collage whose pictures were put in a gap still fits its layout to the new count.
  assert.equal(placeEmbeds(collage, ["![[x.jpg]]"], { op: "insert", gap: 1 }, countOf, null), "> [!collage]\n> ![[a.jpg]]\n> ![[x.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]");
});

test("replacing the selected picture is a place; with none selected there is no place", () => {
  assert.deepEqual(replacing(2), { op: "replace", index: 2 });
  assert.deepEqual(replacing(0), { op: "replace", index: 0 });
  assert.equal(replacing(null), null);
});

test("an Auto collage is locked only when its shown layout holds exactly its pictures", () => {
  const shown = { template: { id: "3b", count: 3 }, aspect: 1.25 };
  assert.deepEqual(layoutLockFor({ kind: "collage", templateId: null, count: 3 }, shown), { id: "3b", aspect: 1.25 });
  assert.equal(layoutLockFor({ kind: "collage", templateId: "3a", count: 3 }, shown), null, "a layout already chosen");
  assert.equal(layoutLockFor({ kind: "gallery", templateId: null, count: 3 }, shown), null);
  assert.equal(layoutLockFor({ kind: "collage", templateId: null, count: 10 }, { template: { id: "3b", count: 3 }, aspect: 1.25 }), null, "past the largest template");
  assert.equal(layoutLockFor({ kind: "collage", templateId: null, count: 3 }, { template: null, aspect: null }), null);
  assert.equal(layoutLockFor({ kind: "collage", templateId: null, count: 3 }, { template: shown.template, aspect: null }), null);
});

test("a swap or a replace locks an Auto collage in the same rewrite; a gallery move and an append do not", () => {
  const auto = "> [!collage]\n> ![[a.jpg]]\n> ![[b.jpg]]\n> ![[c.jpg]]";
  const lock = { id: "3b", aspect: 1.25 };
  assert.equal(applyRearrange(auto, { op: "swap", a: 0, b: 2 }, lock), "> [!collage-3b|pw:aspect=1.25]\n> ![[c.jpg]]\n> ![[b.jpg]]\n> ![[a.jpg]]");
  assert.equal(addEmbeds(auto, ["![[x.jpg]]"], 1, countOf, lock), "> [!collage-3b|pw:aspect=1.25]\n> ![[a.jpg]]\n> ![[x.jpg]]\n> ![[c.jpg]]");
  assert.equal(addEmbeds(auto, ["![[x.jpg]]"], null, countOf, lock), auto + "\n> ![[x.jpg]]");
  assert.equal(applyRearrange(gallery(3), { op: "move", from: 0, to: 2 }, lock), "![[p1.jpg]]\n![[p2.jpg]]\n![[p0.jpg]]");
});
