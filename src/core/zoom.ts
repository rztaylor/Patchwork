// Pure maths for the lightbox: zoom about a point, pan limits, pinch, swipe and double-tap, stepping, and
// putting a block's pictures in note order. Which pictures the view command opens is `lightboxPicks` in keyboard.ts.
// No DOM, no Obsidian imports.

import { clamp, type Point } from "./focus.ts";

export { clamp, type Point };
export interface Size { w: number; h: number }

export const MIN_SCALE = 1;
export const MAX_SCALE = 6;


/**
 * The lightbox's pictures in note order, given each one's place in the note as drawn on the page
 * (`undefined` where the page holds them in note order already, as galleries do). A stable sort, so
 * pictures without a place keep their page order, after those with one.
 */
export function inNoteOrder<T>(items: T[], placeOf: (item: T) => number | undefined): T[] {
  const key = (t: T) => placeOf(t) ?? Infinity;
  return items.map((t, i) => ({ t, i })).sort((a, b) => key(a.t) - key(b.t) || a.i - b.i).map((x) => x.t);
}

/**
 * New translation after changing scale from s1 to s2 so that the image point under `p`
 * stays under `p`. `t` and `p` are measured from the centre of the viewport, and the image
 * is scaled about its own centre.
 */
export function zoomAt(t: Point, s1: number, s2: number, p: Point): Point {
  const k = s2 / s1;
  return { x: p.x - k * (p.x - t.x), y: p.y - k * (p.y - t.y) };
}

/** Keep the scaled image covering the viewport; an image smaller than the viewport stays centred. */
export function clampPan(t: Point, scale: number, img: Size, view: Size): Point {
  const maxX = Math.max(0, (img.w * scale - view.w) / 2);
  const maxY = Math.max(0, (img.h * scale - view.h) / 2);
  // `+ 0` turns a possible -0 into 0.
  return { x: clamp(t.x, -maxX, maxX) + 0, y: clamp(t.y, -maxY, maxY) + 0 };
}

/** Scale after a wheel event. Pinch gestures on a trackpad arrive as ctrl+wheel and need a larger factor. */
export function scaleFromWheel(scale: number, deltaY: number, pinch: boolean): number {
  const k = pinch ? 0.01 : 0.0015;
  return clamp(scale * Math.exp(-deltaY * k), MIN_SCALE, MAX_SCALE);
}

export type SwipeResult = "next" | "prev" | "close" | null;

/** Decide what a finished single-finger drag means. Only applies when not zoomed in. */
export function classifySwipe(dx: number, dy: number, dtMs: number, scale: number): SwipeResult {
  if (scale > 1.01 || dtMs > 700) return null;
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax >= 60 && ax >= 1.5 * ay) return dx < 0 ? "next" : "prev";
  if (dy >= 100 && ay >= 1.5 * ax) return "close";
  return null;
}

/** A tap on the picture: when (ms) and where. */
export interface Tap { time: number; p: Point }

/** The most time (ms) between two taps of a double-tap, and how far apart (px) they may land. */
export const DOUBLE_TAP_MS = 300;
export const DOUBLE_TAP_REACH = 30;

/** Whether `tap` follows `last` soon and near enough to make a double-tap (PAT-174). */
export function isDoubleTap(last: Tap | null, tap: Tap): boolean {
  if (!last) return false;
  const dt = tap.time - last.time;
  return dt >= 0 && dt <= DOUBLE_TAP_MS && distance(last.p, tap.p) <= DOUBLE_TAP_REACH;
}

/** Index after stepping by dir (+1 / -1), or null at either end (no wrap-around). */
export function stepIndex(i: number, dir: 1 | -1, n: number): number | null {
  const j = i + dir;
  return j >= 0 && j < n ? j : null;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** A pinch as it began: the fingers' distance and midpoint (on screen), and the scale and pan then. */
export interface PinchStart { dist: number; scale: number; mid: Point; t: Point }

/**
 * Scale and pan while two fingers pinch, now at `a` and `b`. The picture zooms about where the pinch began
 * (`midFromCentre`: that midpoint from the view's centre) and moves with the fingers; back at the smallest
 * scale it is centred again.
 */
export function pinchTo(start: PinchStart, a: Point, b: Point, midFromCentre: Point): { scale: number; t: Point } {
  const scale = clamp(start.scale * (distance(a, b) / start.dist), MIN_SCALE, MAX_SCALE);
  if (scale === MIN_SCALE) return { scale, t: { x: 0, y: 0 } };
  const t = zoomAt(start.t, start.scale, scale, midFromCentre);
  const now = midpoint(a, b);
  return { scale, t: { x: t.x + (now.x - start.mid.x), y: t.y + (now.y - start.mid.y) } };
}
