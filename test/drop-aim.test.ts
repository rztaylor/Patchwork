import test from "node:test";
import assert from "node:assert/strict";
import type { Box } from "../src/core/arrange.ts";
import type { CollageTarget, DropTarget } from "../src/core/drop.ts";
import { aimDrop, type DrawnNote, edgeScroll, markInView, slotLines, slotY } from "../src/core/dropAim.ts";

const box = (left: number, top: number, width: number, height: number): Box => ({ left, right: left + width, top, width, height });

/**
 * A note as drawn, 400 wide from x 100, with its document starting at y 50:
 *   line 0   a paragraph           50 to 74
 *   line 2   a single picture      100 to 200, 200 wide
 *   line 4   gallery A             224 to 324: pictures 0 and 1 in one row, 2 in the next
 *   line 8   gallery B             334 to 384: two pictures; only 10 px under A, so both are in reach between them
 *   line 11  a collage             408 to 508
 */
const drawn: DrawnNote = {
  collages: [{ line: 11, box: box(100, 408, 400, 100) }],
  // The second is a picture inside the collage, which Obsidian draws as it does a single one.
  pictures: [{ line: 2, box: box(100, 100, 200, 100) }, { line: 11, box: box(100, 408, 200, 100) }],
  galleries: [
    { line: 4, box: box(100, 224, 400, 100), cells: [box(100, 224, 195, 45), box(305, 224, 195, 45), box(100, 279, 400, 45)] },
    { line: 8, box: box(100, 334, 400, 50), cells: [box(100, 334, 195, 50), box(305, 334, 195, 50)] },
  ],
  slots: [
    { target: { kind: "line", line: 0 }, above: null, below: 0 },
    { target: { kind: "line", line: 2 }, above: 24, below: 50 },
    { target: { kind: "line", line: 4 }, above: 150, below: 174 },
    { target: { kind: "line", line: 14 }, above: 458, below: null },
  ],
  documentTop: 50,
  column: { left: 100, width: 400 },
};
const lineTargets: DropTarget[] = drawn.slots.map((s) => s.target);
const picture: DropTarget[] = [{ kind: "picture", line: 2, after: false }, { kind: "picture", line: 2, after: true }];
const gaps = (line: number, ...at: number[]): DropTarget[] => at.map((gap) => ({ kind: "gap", line, gap }));
const targets = [...lineTargets, ...gaps(4, 0, 1, 2, 3), ...gaps(8, 0, 1, 2), ...picture];
const collages: CollageTarget[] = [{ startLine: 11, endLine: 13 }];

/** What the pointer means at (x, y), in short: "line 4", "gap 4:1", "picture 2 after", "collage 11". */
function at(x: number, y: number, offers: { targets?: DropTarget[]; collages?: CollageTarget[] } = {}, note = drawn): string | null {
  const aim = aimDrop({ x, y }, { targets, collages, ...offers }, note);
  if (!aim) return null;
  if (aim.kind === "collage") return `collage ${aim.collage.startLine}`;
  const t = aim.target;
  return t.kind === "line" ? `line ${t.line}` : t.kind === "gap" ? `gap ${t.line}:${t.gap}` : `picture ${t.line} ${t.after ? "after" : "before"}`;
}
const mark = (x: number, y: number) => {
  const aim = aimDrop({ x, y }, { targets, collages }, drawn);
  return aim?.kind === "place" ? aim.mark : null;
};

test("over a collage that can take the picture, the whole collage is meant, edges included", () => {
  assert.equal(at(300, 450), "collage 11");
  for (const [x, y] of [[100, 408], [500, 408], [100, 508], [500, 508]]) assert.equal(at(x, y), "collage 11", `${x},${y}`);
  for (const [x, y] of [[99, 450], [501, 450], [300, 407], [300, 509]]) assert.notEqual(at(x, y), "collage 11", `${x},${y}`);
});

test("a collage comes before a picture, a gallery and the lines", () => {
  const all: DrawnNote = { ...drawn, collages: [{ line: 11, box: box(0, 0, 600, 600) }] };
  assert.equal(at(150, 150, {}, all), "collage 11");
  assert.equal(at(200, 250, {}, all), "collage 11");
  assert.equal(at(550, 60, {}, all), "collage 11");
});

test("over a collage that cannot take the picture, the nearest line is meant, not the pictures in it", () => {
  assert.equal(at(150, 450, { collages: [] }), "line 14");
  assert.equal(at(150, 450, { collages: [{ startLine: 20, endLine: 22 }] }), "line 14");
});

test("over a single picture its nearer edge is meant, and the exact middle is before it", () => {
  assert.equal(at(150, 150), "picture 2 before");
  assert.equal(at(200, 150), "picture 2 before");
  assert.equal(at(201, 150), "picture 2 after");
  assert.equal(at(100, 150), "picture 2 before");
  assert.equal(at(300, 150), "picture 2 after");
  assert.equal(at(99, 150), "line 4");
  assert.equal(at(301, 150), "line 4");
  assert.deepEqual(mark(150, 150), { x: 97, y: 100, length: 100, upright: true });
  assert.deepEqual(mark(250, 150), { x: 303, y: 100, length: 100, upright: true });
});

test("the top and bottom fifth of a single picture mean the lines above and below it, up to 24 px", () => {
  assert.equal(at(150, 119), "line 2");
  assert.equal(at(150, 120), "picture 2 before");
  assert.equal(at(150, 180), "picture 2 before");
  assert.equal(at(150, 181), "line 4");
  const tall: DrawnNote = { ...drawn, collages: [], galleries: [], pictures: [{ line: 2, box: box(100, 100, 200, 400) }] };
  assert.equal(at(150, 123, {}, tall), "line 2");
  assert.equal(at(150, 124, {}, tall), "picture 2 before");
  assert.equal(at(150, 476, {}, tall), "picture 2 before");
  assert.equal(at(150, 477, {}, tall), "line 14");
});

test("a single picture comes before a gallery within reach of it, unless it is not offered", () => {
  const close: DrawnNote = { ...drawn, galleries: [{ line: 4, box: box(100, 90, 400, 200), cells: [box(100, 90, 195, 200), box(305, 90, 195, 200)] }] };
  assert.equal(at(290, 150, {}, close), "picture 2 after");
  assert.equal(at(290, 150, { targets: [...lineTargets, ...gaps(4, 0, 1, 2)] }, close), "gap 4:1");
  // Only the side that is offered.
  assert.equal(at(290, 150, { targets: [...lineTargets, picture[0]] }), "line 4");
  assert.equal(at(110, 150, { targets: [...lineTargets, picture[0]] }), "picture 2 before");
});

test("over a gallery the nearest gap is meant, and not the lines", () => {
  assert.equal(at(110, 240), "gap 4:0");
  assert.equal(at(280, 240), "gap 4:1");
  assert.equal(at(320, 240), "gap 4:1");
  assert.deepEqual(mark(280, 240), { x: 300, y: 224, length: 45, upright: true });
  assert.deepEqual(mark(110, 240), { x: 97, y: 224, length: 45, upright: true });
  // The end of the first row and the start of the second are the same gap, each marked where the pointer is.
  assert.equal(at(490, 240), "gap 4:2");
  assert.deepEqual(mark(490, 240), { x: 503, y: 224, length: 45, upright: true });
  assert.equal(at(110, 300), "gap 4:2");
  assert.deepEqual(mark(110, 300), { x: 97, y: 279, length: 45, upright: true });
  assert.equal(at(490, 300), "gap 4:3");
});

test("a gap marker above or below the pointer counts as far as it is away, up and down as well as across", () => {
  // At the right edge between the rows: 4 px under the first row's end, 6 px over the second's.
  assert.equal(at(503, 273), "gap 4:2");
  assert.equal(at(503, 275), "gap 4:3");
  // The gap between the first two is 40 px across and 5 px up: the start of the second row is farther.
  assert.equal(at(260, 274), "gap 4:1");
  // At the left, the start of the first row and of the second: the nearer up or down.
  assert.equal(at(140, 273), "gap 4:0");
  assert.equal(at(140, 275), "gap 4:2");
});

test("of a gallery's gaps only those offered are meant; with none offered, the nearest line is", () => {
  assert.equal(at(320, 240, { targets: [...lineTargets, ...gaps(4, 0, 3)] }), "gap 4:3");
  assert.equal(at(280, 240, { targets: [...lineTargets, ...gaps(8, 0, 1, 2)] }), "line 4");
  assert.equal(at(280, 240, { targets: lineTargets }), "line 4");
});

test("a gallery is aimed at from up to 8 px outside it", () => {
  const one: DrawnNote = { ...drawn, collages: [], galleries: [drawn.galleries[0]] };
  assert.equal(at(280, 216, {}, one), "gap 4:1");
  assert.equal(at(280, 215, {}, one), "line 4");
  assert.equal(at(280, 332, {}, one), "gap 4:1");
  assert.equal(at(280, 333, {}, one), "line 4");
  assert.equal(at(92, 240, {}, one), "gap 4:0");
  assert.equal(at(91, 240, {}, one), "line 4");
  assert.equal(at(508, 240, {}, one), "gap 4:2");
  assert.equal(at(509, 240, {}, one), "line 4");
});

test("with two galleries within reach the nearer one is meant, whichever comes first in the note", () => {
  // Between A, which ends at 324, and B, which starts at 334.
  assert.equal(at(490, 326), "gap 4:3");
  assert.equal(at(490, 328), "gap 4:3");
  assert.equal(at(490, 330), "gap 8:2");
  assert.equal(at(490, 332), "gap 8:2");
  // As near to one as to the other: the first in the note.
  assert.equal(at(490, 329), "gap 4:3");
  // On the first line of B, A is still within reach, but the pointer is over B.
  const touching: DrawnNote = { ...drawn, galleries: [drawn.galleries[0], { ...drawn.galleries[1], box: box(100, 325, 400, 59) }] };
  assert.equal(at(490, 326, {}, touching), "gap 8:2");
  // Side by side, the same across.
  const [a, b] = drawn.galleries;
  const beside: DrawnNote = { ...drawn, galleries: [{ ...a, box: box(100, 224, 190, 100) }, { ...b, box: box(300, 224, 200, 100) }] };
  assert.equal(at(297, 250, {}, beside)?.slice(0, 5), "gap 8");
  assert.equal(at(293, 250, {}, beside)?.slice(0, 5), "gap 4");
});

test("away from pictures and galleries the nearest line is meant, however far, marked across the note", () => {
  assert.equal(at(900, 80), "line 2");
  assert.equal(at(300, -500), "line 0");
  assert.equal(at(300, 5000), "line 14");
  // Halfway between two lines (50 and 87): the first.
  assert.equal(at(400, 68), "line 0");
  assert.equal(at(400, 68.5), "line 0");
  assert.equal(at(400, 69), "line 2");
  assert.deepEqual(mark(400, 80), { x: 100, y: 87, length: 400, upright: false });
});

test("with nothing offered or drawn there is nowhere to drop", () => {
  const bare: DrawnNote = { ...drawn, collages: [], pictures: [], galleries: [], slots: [] };
  assert.equal(at(150, 150, {}, bare), null);
  assert.equal(at(150, 150, { targets: [], collages: [] }, { ...drawn, slots: [] }), null);
});

test("a line target goes between the last line above it that is not blank and its own line", () => {
  const lines = ["One.", "", "  ", "Two.", "Three.", ""];
  assert.deepEqual(slotLines(lines, 3), { above: 0, below: 3 });
  assert.deepEqual(slotLines(lines, 4), { above: 3, below: 4 });
  assert.deepEqual(slotLines(lines, 0), { above: null, below: 0 });
  // After the last block, a blank line there is the line below; past the last line there is none.
  assert.deepEqual(slotLines(lines, 5), { above: 4, below: 5 });
  assert.deepEqual(slotLines(lines, 6), { above: 4, below: null });
  assert.deepEqual(slotLines(["", "", "Text."], 2), { above: null, below: 2 });
});

test("a line marker goes halfway across the gap, or just outside the only block beside it", () => {
  assert.equal(slotY(100, 124), 112);
  assert.equal(slotY(0, 10), 5);
  assert.equal(slotY(null, 40), 34);
  assert.equal(slotY(null, 4), 0, "never above the top of the document");
  assert.equal(slotY(100, null), 106);
  assert.equal(slotY(null, null), 6);
});

test("a marker is shown while any of it is in the note's view", () => {
  const view = box(0, 100, 400, 200);
  const across = (y: number) => markInView({ x: 0, y, length: 400, upright: false }, view);
  assert.deepEqual([99, 100, 300, 301].map(across), [false, true, true, false]);
  // An upright marker reaches down from its top.
  const upright = (y: number) => markInView({ x: 0, y, length: 50, upright: true }, view);
  assert.deepEqual([49, 50, 300, 301].map(upright), [false, true, true, false]);
});

test("the note scrolls near its edges, faster the nearer, and no faster beyond them", () => {
  const view = box(0, 100, 400, 600);
  assert.equal(edgeScroll(400, view), 0);
  assert.equal(edgeScroll(156, view), 0);
  assert.equal(edgeScroll(644, view), 0);
  assert.equal(edgeScroll(128, view), -10);
  assert.equal(edgeScroll(672, view), 10);
  assert.equal(edgeScroll(100, view), -20);
  assert.equal(edgeScroll(700, view), 20);
  assert.equal(edgeScroll(-300, view), -20);
  assert.equal(edgeScroll(2000, view), 20);
  // In a view too short for both edges, up comes first.
  assert.equal(edgeScroll(128, box(0, 100, 400, 60)), -10);
});
