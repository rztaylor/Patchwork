// Pure: which place the pointer means while a picture is dragged around the note, where its marker goes, and
// how fast the note scrolls near its edges. Takes a point and the boxes measured on screen; the drag itself
// (livePreview/pictureDrag.ts) measures, paints and applies. Which places are offered at all is `dropTargets`
// and `collageDropTargets` in drop.ts. No DOM, no Obsidian imports.
import { type Box, gapMarks } from "./arrange.ts";
import type { CollageTarget, DropTarget } from "./drop.ts";
import type { Point } from "./focus.ts";
import { blank } from "./noteLines.ts";

/** How far outside a gallery the pointer may be and still aim at its gaps. */
const GALLERY_REACH = 8;
/**
 * The top and bottom bands of a single picture, as a share of its height (at most PICTURE_BAND_MAX px),
 * where the pointer still aims at the line between blocks above or below rather than at the picture.
 */
const PICTURE_BAND = 0.2;
const PICTURE_BAND_MAX = 24;
/** How far outside its picture a marker at a picture's edge, or at the end or start of a gallery's row, sits. */
const MARK_OUTSET = 3;
/** How far above the first block, or below the last, a line marker with nothing on its other side sits. */
const LINE_OUTSET = 6;
/** Distance from the top or bottom edge of the note's view where it starts to scroll, and its top speed. */
const EDGE = 56;
const MAX_SPEED = 20; // px per frame at the very edge

/** Something drawn in the note: the line of the note it starts on, and its box on screen. */
export interface DrawnBox { line: number; box: Box }

/** A line target with the edges of the blocks it goes between, from the top of the document (see `slotLines`). */
export interface LineSlot { target: DropTarget; above: number | null; below: number | null }

/** What is drawn of the note now, each list in the order of the note. */
export interface DrawnNote {
  collages: readonly DrawnBox[];
  /** The pictures Obsidian draws itself, single or not. */
  pictures: readonly DrawnBox[];
  galleries: readonly (DrawnBox & { cells: readonly Box[] })[];
  slots: readonly LineSlot[];
  /** Where the top of the document is on screen, and the column its text fills. */
  documentTop: number;
  column: { left: number; width: number };
}

/** Where to draw a marker: `length` px down from (x, y) if upright, else to the right. */
export interface DropMark { x: number; y: number; length: number; upright: boolean }

/** What the pointer means: a collage the picture would be added to, or a place in the note with its marker. */
export type DropAim =
  | { kind: "collage"; collage: CollageTarget }
  | { kind: "place"; target: DropTarget; mark: DropMark };

type PlaceAim = Extract<DropAim, { kind: "place" }>;

/** How far a point is from a box: 0 inside it. */
function distanceTo(p: Point, b: Pick<Box, "left" | "right" | "top" | "height">): number {
  return Math.hypot(Math.max(b.left - p.x, p.x - b.right, 0), Math.max(b.top - p.y, p.y - (b.top + b.height), 0));
}

/** Whether a point is in a box made `dx` px wider and `dy` px taller on each side. */
function inside(p: Point, b: Box, dx = 0, dy = dx): boolean {
  return p.x >= b.left - dx && p.x <= b.right + dx && p.y >= b.top - dy && p.y <= b.top + b.height + dy;
}

/** The item with the smallest distance, the first of equals; null for an empty list. */
function nearest<T>(items: readonly T[], distance: (item: T) => number): T | null {
  let best: T | null = null, bestDistance = Infinity;
  for (const item of items) {
    const d = distance(item);
    if (d < bestDistance) { best = item; bestDistance = d; }
  }
  return best;
}

/** The collage under the pointer, if the picture can be added to it. */
function collageAim(p: Point, collages: readonly CollageTarget[], drawn: DrawnNote): DropAim | null {
  const over = drawn.collages.find((c) => inside(p, c.box));
  const collage = over && collages.find((c) => c.startLine === over.line);
  return collage ? { kind: "collage", collage } : null;
}

/**
 * The single picture under the pointer, if the dragged one can be dropped on it: before it over its left
 * half, after it over its right half, marked upright at that edge. Not in the bands at its top and bottom.
 */
function pictureAim(p: Point, targets: readonly DropTarget[], drawn: DrawnNote): PlaceAim | null {
  const over = drawn.pictures.find(({ box }) => inside(p, box, 0, -Math.min(PICTURE_BAND_MAX, box.height * PICTURE_BAND)));
  if (!over) return null;
  const { line, box } = over;
  const after = p.x > box.left + box.width / 2;
  const target = targets.find((t) => t.kind === "picture" && t.line === line && t.after === after);
  if (!target) return null;
  const [m] = gapMarks([box], after ? 1 : 0, MARK_OUTSET);
  return { kind: "place", target, mark: { x: m.x, y: m.top, length: m.height, upright: true } };
}

/** The gap nearest the pointer in the gallery it is over or beside: the nearer gallery, if two are within reach. */
function gapAim(p: Point, targets: readonly DropTarget[], drawn: DrawnNote): PlaceAim | null {
  const gallery = nearest(drawn.galleries.filter((g) => inside(p, g.box, GALLERY_REACH)), (g) => distanceTo(p, g.box));
  if (!gallery) return null;
  // At the end of a row and the start of the next, both marks mean the same gap.
  const marks = targets.flatMap((target) => target.kind === "gap" && target.line === gallery.line
    ? gapMarks(gallery.cells, target.gap, MARK_OUTSET).map((m) => ({ target, m }))
    : []);
  const best = nearest(marks, ({ m }) => distanceTo(p, { left: m.x, right: m.x, top: m.top, height: m.height }));
  return best && { kind: "place", target: best.target, mark: { x: best.m.x, y: best.m.top, length: best.m.height, upright: true } };
}

/** The line between blocks nearest the pointer, however far away it is. */
function lineAim(p: Point, drawn: DrawnNote): PlaceAim | null {
  const lines = drawn.slots.map((s) => ({ target: s.target, y: slotY(s.above, s.below) + drawn.documentTop }));
  const best = nearest(lines, (l) => Math.abs(l.y - p.y));
  return best && { kind: "place", target: best.target, mark: { x: drawn.column.left, y: best.y, length: drawn.column.width, upright: false } };
}

/**
 * What the pointer means, of the places offered: the collage under it, if the picture can be added to it;
 * the single picture under it, to make a gallery of the two; a gap of the gallery it is over or beside;
 * else the nearest line between blocks. Null when none is offered.
 */
export function aimDrop(p: Point, offers: { targets: readonly DropTarget[]; collages: readonly CollageTarget[] }, drawn: DrawnNote): DropAim | null {
  return collageAim(p, offers.collages, drawn) ?? pictureAim(p, offers.targets, drawn) ?? gapAim(p, offers.targets, drawn) ?? lineAim(p, drawn);
}

/**
 * The lines whose blocks a picture dropped before `line` goes between: the last line above that is not blank
 * (null with none), and `line` itself (null after the end of the note).
 */
export function slotLines(lines: readonly string[], line: number): { above: number | null; below: number | null } {
  let above = line - 1;
  while (above >= 0 && blank(lines[above])) above--;
  return { above: above >= 0 ? above : null, below: line < lines.length ? line : null };
}

/**
 * Where a line marker goes, given the bottom of the block above it and the top of the one below: halfway
 * across the gap, or just outside the only one of the two there is (never above the top of the document).
 */
export function slotY(above: number | null, below: number | null): number {
  if (below === null) return (above ?? 0) + LINE_OUTSET;
  return above === null ? Math.max(0, below - LINE_OUTSET) : (above + below) / 2;
}

/** Whether any of a marker is within the note's view, scrolled as it is now. */
export function markInView(mark: DropMark, view: Box): boolean {
  return mark.y + (mark.upright ? mark.length : 0) >= view.top && mark.y <= view.top + view.height;
}

/** How far the note scrolls this frame for a pointer at `y`: up (below 0) near its top edge, down near its bottom, faster the nearer. */
export function edgeScroll(y: number, view: Box): number {
  const fromTop = y - view.top, fromBottom = view.top + view.height - y;
  if (fromTop < EDGE) return -MAX_SPEED * Math.min(1, (EDGE - fromTop) / EDGE);
  if (fromBottom < EDGE) return MAX_SPEED * Math.min(1, (EDGE - fromBottom) / EDGE);
  return 0;
}
