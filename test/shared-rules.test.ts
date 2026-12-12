// Small rules that several parts of the plugin share (PAT-122): each is written once in core and tested here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dropSide, gapMarks, markerX, sameRow, type Box } from "../src/core/arrange.ts";
import { stepOntoBlock, touches } from "../src/core/block.ts";
import { shownCaption } from "../src/core/caption.ts";
import { folderOf, trayPictures, type TrayFilter } from "../src/core/files.ts";
import { floatHintWidth, galleriesWhenOn } from "../src/core/float.ts";
import { lightboxPicks, tabTarget } from "../src/core/keyboard.ts";
import {
  applyNoteGalleryChange, CLEAR_NOTE_GALLERY, NOTE_GALLERY_KEYS, NOTE_KEYS, noteGalleryOverrides, withNoteGalleryChange,
} from "../src/core/noteSettings.ts";
import { collageAspect, layoutChoice, scaledAspect } from "../src/core/templates.ts";
import { pinchTo } from "../src/core/zoom.ts";

test("a caption that is only a picture's file name is not shown, in the lightbox or the note", () => {
  assert.equal(shownCaption("beach.jpg"), undefined);
  assert.equal(shownCaption("photos/Beach at dusk.PNG"), undefined);
  assert.equal(shownCaption(""), undefined);
  assert.equal(shownCaption(undefined), undefined);
  assert.equal(shownCaption("Beach at dusk"), "Beach at dusk");
  assert.equal(shownCaption("Notes on beach.jpg, taken at dusk"), "Notes on beach.jpg, taken at dusk");
});

test("the lightbox opens on the picture at the cursor, skipping pictures whose file is missing", () => {
  assert.deepEqual(lightboxPicks([true, true, true], 1), { picks: [0, 1, 2], start: 1 });
  // The cursor's picture is missing: start on the nearest found one before it.
  assert.deepEqual(lightboxPicks([true, false, true], 1), { picks: [0, 2], start: 0 });
  assert.deepEqual(lightboxPicks([false, true, false, true], 2), { picks: [1, 3], start: 0 });
  assert.deepEqual(lightboxPicks([true, false, true, true], 3), { picks: [0, 2, 3], start: 2 });
  // Nothing found at or before the cursor: start on the first that is.
  assert.deepEqual(lightboxPicks([false, false, true], 0), { picks: [2], start: 0 });
  assert.deepEqual(lightboxPicks([false, false], 1), { picks: [], start: 0 });
  // Before the first picture (-1) or past the last.
  assert.deepEqual(lightboxPicks([true, true], -1), { picks: [0, 1], start: 0 });
  assert.deepEqual(lightboxPicks([true, true], 5), { picks: [0, 1], start: 1 });
});

test("Tab and Shift+Tab move round the focus stops, wrapping at the ends", () => {
  assert.equal(tabTarget(0, 3, false), 1);
  assert.equal(tabTarget(2, 3, false), 0);
  assert.equal(tabTarget(0, 3, true), 2);
  assert.equal(tabTarget(2, 3, true), 1);
  // Focus outside the stops: Tab goes to the first, Shift+Tab to the last.
  assert.equal(tabTarget(-1, 3, false), 0);
  assert.equal(tabTarget(-1, 3, true), 2);
  assert.equal(tabTarget(0, 1, false), 0);
  assert.equal(tabTarget(0, 1, true), 0);
});

test("pictures in a gallery cannot float only while galleries are on", () => {
  assert.deepEqual(galleriesWhenOn({ enabled: true, sameLine: false }), { sameLine: false });
  assert.deepEqual(galleriesWhenOn({ enabled: true, sameLine: true }), { sameLine: true });
  assert.equal(galleriesWhenOn({ enabled: false, sameLine: true }), null);
});

test("the float hint fills the rest of the column, as a share of the picture's width", () => {
  assert.equal(floatHintWidth(50), 100);
  assert.equal(floatHintWidth(40), 150);
  assert.equal(floatHintWidth(20), 400);
  assert.equal(floatHintWidth(60), 66.667);
  assert.equal(floatHintWidth(30), 233.333);
});

test("a collage's height scales its shape the same way on the page and in both previews", () => {
  assert.equal(scaledAspect(2, 1), 2);
  assert.equal(scaledAspect(2, 1.25), 1.6);
  assert.equal(scaledAspect(1.5, 0.75), 2);
  assert.equal(scaledAspect(2, 0), 2); // a height of 0 or less keeps the shape
  assert.equal(scaledAspect(2, -1), 2);
  const r = { template: { id: "2a", name: "", count: 2, aspect: "3/2", areas: [] }, mismatch: false, unknownId: false, overflow: [], aspect: null } as never;
  assert.equal(collageAspect(r, 1.2), scaledAspect(1.5, 1.2));
});

test("the layout strip marks Auto, an offered layout, or none", () => {
  const offered = [{ id: "2a" }, { id: "2b" }];
  assert.equal(layoutChoice(null, offered), null);
  assert.equal(layoutChoice("2b", offered), "2b");
  assert.equal(layoutChoice("3a", offered), ""); // a layout for another number of pictures
  assert.equal(layoutChoice("2a", []), "");
});

test("clearing a note's gallery settings removes every one of its properties and nothing else", () => {
  assert.deepEqual([...CLEAR_NOTE_GALLERY.map(([k]) => k)].sort(), Object.keys(NOTE_KEYS).sort());
  assert.ok(CLEAR_NOTE_GALLERY.every(([, v]) => v === null));
  const fm: Record<string, unknown> = { title: "Trip", patchwork: true };
  for (const k of NOTE_GALLERY_KEYS) fm[NOTE_KEYS[k]] = "x";
  applyNoteGalleryChange(fm, CLEAR_NOTE_GALLERY);
  assert.deepEqual(fm, { title: "Trip", patchwork: true });
});

test("a note gallery change writes its properties and the popover's copy alike", () => {
  const fm: Record<string, unknown> = { "patchwork-gap": 4, tags: ["a"] };
  const change = [["radius", 8], ["gap", null], ["frame", "thick"]] as const;
  applyNoteGalleryChange(fm, change);
  assert.deepEqual(fm, { tags: ["a"], "patchwork-radius": 8, "patchwork-frame": "thick" });
  const own = { gap: 4, rowHeight: 300 };
  const next = withNoteGalleryChange(own, change);
  assert.deepEqual(next, { rowHeight: 300, radius: 8, frame: "thick" });
  assert.deepEqual(own, { gap: 4, rowHeight: 300 }, "the old copy is unchanged");
  // The properties read back as what was written.
  assert.deepEqual(noteGalleryOverrides(fm), { radius: 8, frame: "thick" });
});

test("A cursor or selection is in a gallery only within its own range", () => {
  const from = 10, to = 30;
  assert.equal(touches([{ from: 20, to: 20 }], from, to), true);
  assert.equal(touches([{ from: 10, to: 10 }], from, to), true); // its first line's start
  assert.equal(touches([{ from: 30, to: 30 }], from, to), true); // its last line's end
  assert.equal(touches([{ from: 9, to: 9 }], from, to), false); // end of the line above
  assert.equal(touches([{ from: 31, to: 31 }], from, to), false); // start of the line below
  assert.equal(touches([{ from: 8, to: 8 }], from, to), false);
  assert.equal(touches([{ from: 32, to: 32 }], from, to), false);
  assert.equal(touches([{ from: 0, to: 40 }], from, to), true); // a selection across it
  assert.equal(touches([{ from: 0, to: 8 }, { from: 33, to: 40 }], from, to), false);
  assert.equal(touches([{ from: 0, to: 8 }, { from: 25, to: 26 }], from, to), true);
  assert.equal(touches([], from, to), false);
});

test("Up and Down stop on a drawn gallery instead of jumping over it", () => {
  const blocks = [{ startLine: 4, endLine: 6, from: 40, to: 70 }];
  assert.equal(stepOntoBlock(3, 7, blocks), 40); // down from the line above: its start
  assert.equal(stepOntoBlock(7, 3, blocks), 70); // up from the line below: its end
  assert.equal(stepOntoBlock(2, 3, blocks), null); // an ordinary move
  assert.equal(stepOntoBlock(3, 4, blocks), null); // already landed in it
  assert.equal(stepOntoBlock(4, 7, blocks), null); // leaving it moves on
  assert.equal(stepOntoBlock(1, 9, blocks), null); // Page Down and the like pass by
  assert.equal(stepOntoBlock(3, 7, []), null);
});

const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, width, height, right: left + width });

test("a drop goes before a picture on its left half and after it on its right half", () => {
  const b = box(100, 0, 80, 60);
  assert.equal(dropSide(100, b), "before");
  assert.equal(dropSide(139, b), "before");
  assert.equal(dropSide(140, b), "after");
  assert.equal(dropSide(180, b), "after");
});

test("a neighbour is in the same row when the tops are less than half a row apart", () => {
  const b = box(100, 100, 80, 60);
  assert.equal(sameRow(b, box(190, 100, 80, 60)), true);
  assert.equal(sameRow(b, box(190, 129, 80, 60)), true);
  assert.equal(sameRow(b, box(190, 130, 80, 60)), false);
  assert.equal(sameRow(b, box(0, 71, 80, 60)), true);
  assert.equal(sameRow(b, box(0, 70, 80, 60)), false);
});

test("the drop marker sits in the middle of the gap, or at the edge with no neighbour", () => {
  const b = box(100, 0, 80, 60);
  assert.equal(markerX("before", b, box(10, 0, 80, 60)), 95);
  assert.equal(markerX("after", b, box(190, 0, 80, 60)), 185);
  assert.equal(markerX("before", b, null), 100);
  assert.equal(markerX("after", b, null), 180);
});

test("a pinch zooms about where it began and moves with the fingers", () => {
  const start = { dist: 100, scale: 1, mid: { x: 500, y: 400 }, t: { x: 0, y: 0 } };
  // Fingers twice as far apart, about the centre, not moved: zoom 2x, no pan.
  assert.deepEqual(pinchTo(start, { x: 400, y: 400 }, { x: 600, y: 400 }, { x: 0, y: 0 }), { scale: 2, t: { x: 0, y: 0 } });
  // Begun 100px right of centre: the point under the fingers stays put.
  assert.deepEqual(pinchTo(start, { x: 400, y: 400 }, { x: 600, y: 400 }, { x: 100, y: 0 }), { scale: 2, t: { x: -100, y: 0 } });
  // The fingers moved 30px down as they spread.
  assert.deepEqual(pinchTo(start, { x: 400, y: 430 }, { x: 600, y: 430 }, { x: 0, y: 0 }), { scale: 2, t: { x: 0, y: 30 } });
  // Pinched in below the smallest scale: centred again.
  const zoomed = { dist: 100, scale: 2, mid: { x: 500, y: 400 }, t: { x: 40, y: 10 } };
  assert.deepEqual(pinchTo(zoomed, { x: 480, y: 400 }, { x: 520, y: 400 }, { x: 0, y: 0 }), { scale: 1, t: { x: 0, y: 0 } });
  // Spread far apart: no more than the largest scale.
  assert.equal(pinchTo(start, { x: 0, y: 400 }, { x: 1000, y: 400 }, { x: 0, y: 0 }).scale, 6);
});

test("the image tray narrows pictures by filter, then sorts by search score or newest first", () => {
  const f = (path: string, mtime: number) => ({ path, stat: { mtime } });
  const files = [f("trip/a.jpg", 1), f("trip/b.png", 3), f("trip/notes.md", 9), f("home/c.jpg", 2), f("d.jpg", 4)];
  const run = (filter: TrayFilter, query = "", linked: string[] = []) => trayPictures(files, {
    filter, sourcePath: "trip/Day 1.md", query, linked: (p) => linked.includes(p),
    score: (q) => (p) => (p.includes(q) ? p.length : null),
  }).map((x) => x.path);
  assert.deepEqual(run("all"), ["d.jpg", "trip/b.png", "home/c.jpg", "trip/a.jpg"]);
  assert.deepEqual(run("folder"), ["trip/b.png", "trip/a.jpg"]);
  assert.deepEqual(run("note", "", ["home/c.jpg", "trip/notes.md"]), ["home/c.jpg"]);
  // A search keeps matches only, best score first (here the longest path; equal scores keep the vault's order).
  assert.deepEqual(run("all", "jpg"), ["trip/a.jpg", "home/c.jpg", "d.jpg"]);
  assert.deepEqual(run("all", "png"), ["trip/b.png"]);
  assert.deepEqual(run("all", "  "), run("all"), "a blank search is no search");
  assert.deepEqual(run("folder", "zzz"), []);
});

test("a path's folder is everything before its last slash", () => {
  assert.equal(folderOf("a/b/c.jpg"), "a/b");
  assert.equal(folderOf("c.jpg"), "");
  // A note at the top of the vault sees only top-level pictures in its folder.
  const top = trayPictures([{ path: "x.jpg", stat: { mtime: 1 } }, { path: "a/y.jpg", stat: { mtime: 2 } }], {
    filter: "folder", sourcePath: "Note.md", query: "", linked: () => false, score: () => () => null,
  });
  assert.deepEqual(top.map((x) => x.path), ["x.jpg"]);
});

test("gapMarks: one marker between pictures in a row, two where the gap wraps, edges at the ends (PAT-165)", () => {
  const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, width, height, right: left + width });
  // Two pictures in the first row, one in the second.
  const cells = [box(0, 0, 100, 60), box(104, 0, 100, 60), box(0, 64, 100, 60)];
  assert.deepEqual(gapMarks(cells, 0, 3), [{ x: -3, top: 0, height: 60 }]);
  assert.deepEqual(gapMarks(cells, 1, 3), [{ x: 102, top: 0, height: 60 }]);
  assert.deepEqual(gapMarks(cells, 2, 3), [{ x: 207, top: 0, height: 60 }, { x: -3, top: 64, height: 60 }]);
  assert.deepEqual(gapMarks(cells, 3), [{ x: 100, top: 64, height: 60 }]);
  assert.deepEqual(gapMarks([], 0), []);
});
