// The editor dialog's rearranging rules: where a dragged or tapped picture goes, what Alt+Arrow does,
// when a picture may be removed, how new images go in, and when an Auto collage's layout is locked so it
// does not jump. The dialog asks these and applies the answer; the text rewrites are in `edit.ts` and `layoutEdit.ts`.
// Also where the marker of a drop between pictures is drawn (`gapMarks`), here and in the note (`dropAim.ts`). Pure.
import { appendEmbed, insertEmbed, moveEmbed, moveToGap, removeEmbed, replaceEmbed, swapEmbeds } from "./edit.ts";
import { fitTemplateToCount, pinLayout } from "./layoutEdit.ts";

/** The fewest images a gallery or collage in the note keeps, and a new collage needs (canInsertDraft, draft.ts). */
export const MIN_IMAGES = 2;

import type { BlockKind } from "./block.ts";
export type { BlockKind };
/** Which half of a target a drop between targets was over. */
export type Side = "before" | "after";

/** A change to the order of a block's pictures. Collages swap two cells; galleries move one picture. */
export type Rearrange = { op: "swap"; a: number; b: number } | { op: "move"; from: number; to: number };

/** The layout an Auto collage is locked to (`pinLayout`), or null to leave its header alone. */
export type LayoutLock = { id: string; aspect: number } | null;

/** How many images a template holds, by id (undefined for an unknown id). */
export type TemplateCount = (id: string) => number | undefined;

/** The gap a drop lands in: before slot i, or after it. Gap g sits before picture g; gap count is the end. */
export function gapOf(i: number, side: Side | undefined): number { return side === "after" ? i + 1 : i; }

/**
 * What dropping picture `from` on picture `slot` does: in a collage the two swap; in a gallery `from`
 * moves into the gap on `side` of `slot`. Null when nothing would change (a picture dropped on itself,
 * or into a gap beside itself) or an index is out of range.
 */
export function dropRearrange(kind: BlockKind, from: number, slot: number, side: Side | undefined, count: number): Rearrange | null {
  if (from < 0 || from >= count || slot < 0 || slot >= count) return null;
  if (kind === "collage") return from === slot ? null : { op: "swap", a: from, b: slot };
  const to = moveToGap(from, gapOf(slot, side), count);
  return to === null ? null : { op: "move", from, to };
}

/**
 * Whether the drop marker shows the gap on `side` of `slot` for a gallery drag. A picture from the tray
 * (`from` undefined) is always added; a picture of the gallery only where the drop would move it.
 */
export function dropAccepted(from: number | undefined, slot: number, side: Side, count: number): boolean {
  return from === undefined || dropRearrange("gallery", from, slot, side, count) !== null;
}

/** Where new pictures go in a block: over picture `index`, or into gap `gap`. With no place (null) they go at the end. */
export type Place = { op: "replace"; index: number } | { op: "insert"; gap: number };

/**
 * Where a picture new to the block goes when it is dropped on `slot`, whether dragged from the tray or a
 * file from outside Obsidian: a collage cell is replaced; in a gallery it goes into the gap on `side`, so
 * dragging never replaces a gallery picture.
 */
export function trayDrop(kind: BlockKind, slot: number, side: Side | undefined): Place {
  return kind === "collage" ? { op: "replace", index: slot } : { op: "insert", gap: gapOf(slot, side) };
}

/** The place that replaces the selected picture (a tray click, a paste, Replace…); none with nothing selected. */
export function replacing(selected: number | null): Place | null {
  return selected === null ? null : { op: "replace", index: selected };
}

/**
 * A tap on picture i: selects it, or clears the selection when it is already selected. A tap never
 * rearranges: pictures are swapped or moved only by dragging, or Alt+arrow (PAT-146).
 */
export function tapSlot(selected: number | null, i: number): number | null {
  return selected === i ? null : i;
}

/**
 * Alt+Left or Alt+Right with picture `selected` chosen: a collage swaps it with its neighbour, a gallery
 * moves it one place. The selection follows the picture. Null at either end, or with nothing selected.
 */
export function altArrow(kind: BlockKind, selected: number | null, dir: -1 | 1, count: number): { selected: number; change: Rearrange } | null {
  if (selected === null || selected < 0 || selected >= count) return null;
  const to = selected + dir;
  if (to < 0 || to >= count) return null;
  return { selected: to, change: kind === "collage" ? { op: "swap", a: selected, b: to } : { op: "move", from: selected, to } };
}

/** A selected index after the block changed: kept while that picture still exists, otherwise cleared. */
export function keepIndex(i: number | null, count: number): number | null {
  return i !== null && i >= 0 && i < count ? i : null;
}

/**
 * The layout to lock an Auto collage to before its pictures change places, so the dialog's preview stays
 * as it is: only an Auto collage (no template named) whose shown template holds exactly its pictures. Past
 * a collage's ninth image no template names them all, so nothing is locked.
 */
export function layoutLockFor(
  b: { kind: BlockKind; templateId: string | null; count: number },
  shown: { template: { id: string; count: number } | null; aspect: number | null },
): LayoutLock {
  if (b.kind !== "collage" || b.templateId !== null) return null;
  const { template, aspect } = shown;
  if (!template || aspect === null || template.count !== b.count) return null;
  return { id: template.id, aspect };
}

/** Apply a lock to a block's text (nothing for null). */
function locked(text: string, lock: LayoutLock): string { return lock ? pinLayout(text, lock.id, lock.aspect) : text; }

/** Rearrange a block's text in one rewrite. A swap locks an Auto collage first; a gallery move needs no lock. */
export function applyRearrange(text: string, r: Rearrange, lock: LayoutLock): string {
  return r.op === "swap" ? swapEmbeds(locked(text, lock), r.a, r.b) : moveEmbed(text, r.from, r.to);
}

/** Whether a picture may be removed: a new block may shrink to nothing, one in the note keeps MIN_IMAGES. */
export function canRemove(count: number, isDraft: boolean): boolean { return isDraft || count > MIN_IMAGES; }

/** Remove picture i in one rewrite; a collage whose template no longer fits the count switches to Auto. */
export function removePicture(text: string, i: number, countOf: TemplateCount): string {
  return fitTemplateToCount(removeEmbed(text, i), countOf);
}

/**
 * Put new image embeds into a block in one rewrite: the first replaces picture `replaceIndex` (the others
 * are appended after the last picture), or with no index they are all appended. Replacing locks an Auto
 * collage first, so the other cells stay put. A collage whose template no longer fits the count switches
 * to Auto.
 */
export function addEmbeds(text: string, embeds: string[], replaceIndex: number | null, countOf: TemplateCount, lock: LayoutLock): string {
  if (!embeds.length) return text;
  const queue = [...embeds];
  let out = text;
  if (replaceIndex !== null) out = replaceEmbed(locked(out, lock), replaceIndex, queue.shift()!);
  for (const embed of queue) out = appendEmbed(out, embed);
  return fitTemplateToCount(out, countOf);
}

/**
 * Put new image embeds into a block at `place` in one rewrite: into a gap they go in together, in order;
 * over a picture or with no place they go in as `addEmbeds` puts them. A collage whose template no longer
 * fits the count switches to Auto.
 */
export function placeEmbeds(text: string, embeds: string[], place: Place | null, countOf: TemplateCount, lock: LayoutLock): string {
  if (place?.op !== "insert") return addEmbeds(text, embeds, place ? place.index : null, countOf, lock);
  const gap = Math.max(0, place.gap);
  return fitTemplateToCount(embeds.reduce((out, embed, k) => insertEmbed(out, gap + k, embed), text), countOf);
}

/** An element's box on screen (a DOMRect), as far as dropping needs it. */
export interface Box { left: number; right: number; top: number; width: number; height: number }

/** Which side of a gallery picture a drop at `x` goes: before it on its left half, after it on its right. */
export function dropSide(x: number, target: Box): Side {
  return x < target.left + target.width / 2 ? "before" : "after";
}

/** How far from the pointer a drop between gallery pictures looks for a picture: the gaps are thinner than this. */
export const GAP_REACH = 14;

/**
 * The points to look for a picture at, in order, for a drop at (x, y): the point itself, then `reach` px
 * to its left, right, above and below, so a drop in the gap between two pictures finds one of them. The
 * first point with a picture decides. With no reach, only the point itself.
 */
export function probePoints(x: number, y: number, reach: number): [number, number][] {
  if (reach <= 0) return [[x, y]];
  return [[x, y], [x - reach, y], [x + reach, y], [x, y - reach], [x, y + reach]];
}

/** Whether a neighbouring picture is in the same row as `target` (their tops less than half a row apart). */
export function sameRow(target: Box, other: Box): boolean {
  return Math.abs(target.top - other.top) < target.height / 2;
}

/**
 * Where the drop marker goes: the middle of the gap on `side` of the target, or its edge when no picture
 * in the same row is on that side.
 */
export function markerX(side: Side, target: Box, neighbour: Box | null): number {
  if (side === "before") return neighbour ? (neighbour.right + target.left) / 2 : target.left;
  return neighbour ? (target.right + neighbour.left) / 2 : target.right;
}

/** A place to draw a gap marker: upright, at `x`, from `top` down `height`. */
export interface GapMark { x: number; top: number; height: number }

/**
 * Where to draw gap `gap` (0 to the picture count) of a gallery whose pictures are laid out in `cells`, in
 * order: one marker in the middle of the gap when the pictures either side share a row (`sameRow`), else
 * one at the end of the row before and one at the start of the next, both meaning the same gap. An edge
 * marker sits `outset` px outside its picture. The editor dialog and the note's drag both draw from this.
 */
export function gapMarks(cells: readonly Box[], gap: number, outset = 0): GapMark[] {
  const left = cells[gap - 1], right = cells[gap];
  if (left && right && sameRow(left, right)) return [{ x: markerX("after", left, right), top: left.top, height: left.height }];
  const out: GapMark[] = [];
  if (left) out.push({ x: markerX("after", left, null) + outset, top: left.top, height: left.height });
  if (right) out.push({ x: markerX("before", right, null) - outset, top: right.top, height: right.height });
  return out;
}
