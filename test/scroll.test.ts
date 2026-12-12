import test from "node:test";
import assert from "node:assert/strict";
import { markScroll, restoreScroll, type ScrollBox } from "../src/core/scroll.ts";

/** A box that scrolls when its content is taller (or wider) than it. */
function box(parent: ScrollBox | null, opts: { top?: number; left?: number; tall?: boolean; wide?: boolean } = {}): ScrollBox {
  return {
    scrollTop: opts.top ?? 0, scrollLeft: opts.left ?? 0,
    clientHeight: 100, scrollHeight: opts.tall ? 1000 : 100,
    clientWidth: 100, scrollWidth: opts.wide ? 500 : 100,
    parentElement: parent,
  };
}

test("markScroll notes only boxes that can scroll, up from the start", () => {
  const page = box(null);
  const scroller = box(page, { top: 958, tall: true });
  const line = box(scroller);
  const picture = box(line);
  const marks = markScroll([picture]);
  assert.deepEqual(marks.map((m) => [m.box, m.top, m.left]), [[scroller, 958, 0]]);
});

test("restoring after the editor scrolls to its cursor puts the note back (PAT-191, PAT-192)", () => {
  const scroller = box(null, { top: 958, tall: true });
  const picture = box(box(scroller));
  const marks = markScroll([picture]);
  scroller.scrollTop = 4416; // focus went back to the editor, which scrolled to its cursor
  assert.equal(restoreScroll(marks), true);
  assert.equal(scroller.scrollTop, 958);
  assert.equal(restoreScroll(marks), false, "nothing to do once it is back");
});

test("sideways scroll is kept too", () => {
  const strip = box(null, { left: 40, wide: true });
  const marks = markScroll([box(strip)]);
  strip.scrollLeft = 0;
  assert.equal(restoreScroll(marks), true);
  assert.equal(strip.scrollLeft, 40);
});

test("a box reached from two starts is noted once; missing starts are skipped", () => {
  const scroller = box(null, { top: 10, tall: true });
  const a = box(scroller);
  const b = box(scroller);
  const marks = markScroll([a, null, b, undefined]);
  assert.equal(marks.length, 1);
  assert.equal(marks[0].box, scroller);
});

test("separate scrollers (say a sidebar and the note) are both noted", () => {
  const note = box(null, { top: 300, tall: true });
  const side = box(null, { top: 20, tall: true });
  const marks = markScroll([box(note), box(side)]);
  assert.deepEqual(marks.map((m) => m.top), [300, 20]);
  note.scrollTop = 0; side.scrollTop = 0;
  restoreScroll(marks);
  assert.equal(note.scrollTop, 300);
  assert.equal(side.scrollTop, 20);
});

test("nothing scrolled means nothing to restore", () => {
  assert.deepEqual(markScroll([box(box(null))]), []);
  assert.equal(restoreScroll([]), false);
});
