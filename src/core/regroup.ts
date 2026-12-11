// Pure: change which pictures belong together, and where a single picture sits in the note. Every
// action only adds or removes blank lines, breaks a line between two pictures, or moves a whole line,
// so the note stays plain markdown. No DOM, no Obsidian imports.
import { removePicture, type TemplateCount } from "./arrange.ts";
import { blankAfter, splitCollage } from "./edit.ts";
import { editorBodyStart } from "./frontmatter.ts";
import { readBlockLines } from "./block.ts";
import { isCollageHeader } from "./header.ts";
import { fenceTracker, findEmbedSpans, findImageRuns, parseImageLine, standsAlone, type ImageRun } from "./params.ts";

/** A picture in the note: its line (zero-based) and which embed on that line it is. */
export interface PictureRef { line: number; index: number }

export const PICTURE_ACTIONS = ["split", "takeOut", "moveToStart", "moveToEnd", "joinAbove", "joinBelow", "moveUp", "moveDown"] as const;
export type PictureAction = (typeof PICTURE_ACTIONS)[number];

/** Auto-gallery detection as set (`null` when galleries are off: then nothing can be split or joined). */
export type Galleries = { sameLine: boolean } | null;

const blank = (line: string | undefined) => line !== undefined && line.trim() === "";

/** The n-th picture (zero-based) of the lines `start` to `end`, as a line and an index on that line. */
export function pictureInBlock(lines: readonly string[], start: number, end: number, n: number): PictureRef | null {
  for (let line = start; line <= end && line < lines.length; line++) {
    const count = findEmbedSpans(lines[line]).length;
    if (n < count) return { line, index: n };
    n -= count;
  }
  return null;
}

/** The picture on `line` under the cursor at `ch`: the embed the cursor is in, or the only one on the line. */
export function pictureAtCursor(lines: readonly string[], line: number, ch: number): PictureRef | null {
  const spans = findEmbedSpans(lines[line] ?? "");
  if (spans.length === 1) return { line, index: 0 };
  const index = spans.findIndex((s) => ch >= s.from && ch <= s.to);
  return index < 0 ? null : { line, index };
}

/** Which picture of its block (counted from the block's first line) `at` is. */
function indexInBlock(lines: readonly string[], start: number, at: PictureRef): number {
  let n = at.index;
  for (let line = start; line < at.line; line++) n += findEmbedSpans(lines[line]).length;
  return n;
}

const runAt = (lines: readonly string[], line: number, g: Galleries): ImageRun | undefined =>
  g ? findImageRuns([...lines], g.sameLine).find((r) => r.startLine <= line && line <= r.endLine) : undefined;

/**
 * The lines of a gallery with a break before each picture numbered in `cuts` (counted within the run):
 * a blank line, after breaking the line in two where the picture shares it with the one before.
 */
function cutRun(lines: readonly string[], run: ImageRun, cuts: number[]): string[] {
  const out: string[] = [];
  let n = 0;
  for (let line = run.startLine; line <= run.endLine; line++) {
    const text = lines[line];
    let from = 0;
    for (const span of findEmbedSpans(text)) {
      if (n > 0 && cuts.includes(n)) {
        const before = text.slice(from, span.from).trimEnd();
        if (before) out.push(before);
        out.push("");
        from = span.from;
      }
      n++;
    }
    out.push(text.slice(from));
  }
  return out;
}

const replaceLines = (lines: readonly string[], start: number, end: number, by: string[]): string[] =>
  [...lines.slice(0, start), ...by, ...lines.slice(end + 1)];

/** Split a gallery before the picture, or a collage into two collages. Null for the first picture. */
function split(lines: string[], at: PictureRef, g: Galleries): string[] | null {
  const block = readBlockLines(lines, at.line, g?.sameLine ?? false);
  if (block?.kind === "collage") {
    const text = lines.slice(block.startLine, block.endLine + 1).join("\n");
    const i = indexInBlock(lines, block.startLine, at);
    const parts = i > 0 ? splitCollage(text, [i, findEmbedSpans(text).length - i]) : null;
    if (!parts) return null;
    return replaceLines(lines, block.startLine, block.endLine, (parts + blankAfter(lines[block.endLine + 1])).split("\n"));
  }
  const run = runAt(lines, at.line, g);
  if (!run) return null;
  const i = indexInBlock(lines, run.startLine, at);
  return i > 0 ? replaceLines(lines, run.startLine, run.endLine, cutRun(lines, run, [i])) : null;
}

/**
 * Take a picture out of its gallery: the other pictures stay one gallery, in their order, and the
 * picture is set down on its own line just after it. A gallery of two is only split, so its two
 * pictures keep their order.
 */
function takeOut(lines: string[], at: PictureRef, g: Galleries): string[] | null {
  const run = runAt(lines, at.line, g);
  if (!run) return null;
  const i = indexInBlock(lines, run.startLine, at);
  if (i === run.embeds.length - 1 || run.embeds.length === 2) {
    return replaceLines(lines, run.startLine, run.endLine, cutRun(lines, run, [Math.max(i, 1)]));
  }
  const { gallery, picture } = cutOut(lines, run, at);
  const tail = blankAfter(lines[run.endLine + 1]) ? [""] : [];
  return replaceLines(lines, run.startLine, run.endLine, [...gallery, "", picture, ...tail]);
}

/**
 * The gallery's lines without the picture `at`, and the picture's embed. A picture sharing a line is
 * cut out of it, the pictures either side joined by a space; a line left empty goes.
 */
function cutOut(lines: readonly string[], run: ImageRun, at: PictureRef): { gallery: string[]; picture: string } {
  const text = lines[at.line];
  const span = findEmbedSpans(text)[at.index];
  const left = text.slice(0, span.from).trimEnd();
  const right = text.slice(span.to).trimStart();
  const rest = left && right ? `${left} ${right}` : left || right;
  const gallery = lines.slice(run.startLine, run.endLine + 1);
  gallery.splice(at.line - run.startLine, 1, ...(rest.trim() ? [rest] : []));
  return { gallery, picture: text.slice(span.from, span.to) };
}

/**
 * Move a gallery picture to the start or end of its gallery, on a line of its own; the others keep
 * their order. Null when it is already there.
 */
function moveInGallery(lines: string[], at: PictureRef, g: Galleries, to: "start" | "end"): string[] | null {
  const run = runAt(lines, at.line, g);
  if (!run) return null;
  const i = indexInBlock(lines, run.startLine, at);
  if (to === "start" ? i === 0 : i === run.embeds.length - 1) return null;
  const { gallery, picture } = cutOut(lines, run, at);
  return replaceLines(lines, run.startLine, run.endLine, to === "start" ? [picture, ...gallery] : [...gallery, picture]);
}

/** The picture's own block for joining and moving: its gallery, or its line when the line holds only pictures. */
function ownBlock(lines: string[], at: PictureRef, g: Galleries): { start: number; end: number; single: boolean } | null {
  const run = runAt(lines, at.line, g);
  if (run) return { start: run.startLine, end: run.endLine, single: false };
  if (/^\s*>/.test(lines[at.line] ?? "") || !parseImageLine(lines[at.line] ?? "", true)) return null;
  return { start: at.line, end: at.line, single: true };
}

/**
 * Join the picture (or its gallery) with the pictures above or below, when only blank lines keep them
 * apart: the blank lines go. Null unless that makes one gallery of the two.
 */
function join(lines: string[], at: PictureRef, g: Galleries, dir: -1 | 1): string[] | null {
  const own = g ? ownBlock(lines, at, g) : null;
  if (!own || !g) return null;
  let other = dir < 0 ? own.start - 1 : own.end + 1;
  if (!blank(lines[other])) return null;
  while (blank(lines[other])) other += dir;
  if (other < editorBodyStart(lines) || other >= lines.length) return null;
  const [from, to] = dir < 0 ? [other + 1, own.start - 1] : [own.end + 1, other - 1];
  const out = [...lines.slice(0, from), ...lines.slice(to + 1)];
  const removed = to - from + 1;
  const ownLine = dir < 0 ? own.start - removed : own.start;
  const otherLine = dir < 0 ? other : other - removed;
  const joined = runAt(out, ownLine, g);
  return joined && joined.startLine <= otherLine && otherLine <= joined.endLine ? out : null;
}

/** The first and last line of each block of the note's body: lines with no blank line between them, or a whole code fence. */
function chunks(lines: readonly string[]): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  const fence = fenceTracker();
  let start = -1;
  for (let i = editorBodyStart(lines); i < lines.length; i++) {
    fence.line(lines[i]);
    if (blank(lines[i]) && !fence.open) {
      if (start >= 0) out.push({ start, end: i - 1 });
      start = -1;
    } else if (start < 0) start = i;
  }
  if (start >= 0) out.push({ start, end: lines.length - 1 });
  return out;
}

/**
 * Move a single picture (a line holding only that picture, in no gallery or quote) past the block above
 * or below it. It lands with a blank line on each side, so it joins nothing, and where it was the lines
 * left behind are kept apart if they would otherwise become one gallery. Null when there is nothing to pass.
 */
/** moveUp or moveDown, with the line the picture is on afterwards (for the cursor to follow it). */
export function movePicture(lines: readonly string[], at: PictureRef, g: Galleries, dir: -1 | 1): { lines: string[]; line: number } | null {
  return move([...lines], at, g, dir);
}

function move(lines: string[], at: PictureRef, g: Galleries, dir: -1 | 1): { lines: string[]; line: number } | null {
  if (!movable(lines, at, g)) return null;
  const all = chunks(lines);
  let near = at.line + dir;
  while (blank(lines[near])) near += dir;
  const target = all.find((c) => c.start <= near && near <= c.end);
  if (!target) return null;
  // Moving down, the picture goes before the line after the block it passes; moving up, before that block.
  return moveLine(lines, at, g, dir > 0 ? target.end + 1 : target.start);
}

/**
 * Whether the picture can be moved on its own (Move up/down, or dragged): a line holding only that
 * picture, in no gallery, quote, list, code block or the properties.
 */
function movable(lines: readonly string[], at: PictureRef, g: Galleries): boolean {
  if (at.line < editorBodyStart(lines) || at.line >= lines.length) return false;
  const own = ownBlock([...lines], at, g);
  if (!own?.single || findEmbedSpans(lines[at.line]).length !== 1 || at.index !== 0) return false;
  if (/^\s*([-*+]|\d+[.)])\s/.test(lines[at.line])) return false;
  const fence = fenceTracker();
  for (let i = 0; i < at.line; i++) fence.line(lines[i]);
  return !fence.open;
}

/**
 * The note without a single picture's line. Blank lines on both sides become one (none at the start or
 * end of the body); lines above and below that would now form one gallery keep a blank line between
 * them. `map` gives where a line after the picture's (in the note as it was) is now.
 */
function liftLine(lines: readonly string[], at: PictureRef, g: Galleries): { rest: string[]; map: (i: number) => number } {
  const rest = [...lines.slice(0, at.line), ...lines.slice(at.line + 1)];
  let shift = 0; // lines removed (positive) or added (negative) at the old place, after the picture's own
  const above = at.line - 1 >= editorBodyStart(lines) ? rest[at.line - 1] : undefined;
  const below = rest[at.line];
  if ((above === undefined || blank(above)) && (below === undefined || blank(below))) {
    if (below !== undefined) { rest.splice(at.line, 1); shift = 1; }
    else if (above !== undefined) rest.splice(at.line - 1, 1);
  } else if (g && above !== undefined && below !== undefined && !blank(above) && !blank(below)) {
    const after = runAt(rest, at.line - 1, g);
    if (after && after.endLine >= at.line) { rest.splice(at.line, 0, ""); shift = -1; }
  }
  return { rest, map: (i) => (i > at.line ? i - 1 - shift : i) };
}

/** `text` set down as a line of its own before line `at` of `rest`, with a blank line on each side. */
function setDown(rest: readonly string[], at: number, text: string): { lines: string[]; line: number } {
  const insertAt = Math.max(0, Math.min(rest.length, at));
  const piece = [text];
  if (insertAt > 0 && !blank(rest[insertAt - 1])) piece.unshift("");
  if (insertAt < rest.length && !blank(rest[insertAt])) piece.push("");
  return { lines: [...rest.slice(0, insertAt), ...piece, ...rest.slice(insertAt)], line: insertAt + (piece[0] === "" ? 1 : 0) };
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((l, i) => l === b[i]);

/**
 * The picture's line moved to just before line `to` of the note as it is now (`to` may be the line
 * count: the end). It lands with a blank line on each side, so it joins nothing, and where it was the
 * lines left behind are kept apart if they would otherwise become one gallery. Null when nothing changes.
 */
function moveLine(lines: readonly string[], at: PictureRef, g: Galleries, to: number): { lines: string[]; line: number } | null {
  const { rest, map } = liftLine(lines, at, g);
  const out = setDown(rest, to > at.line ? map(to) : to, lines[at.line]);
  return same(out.lines, lines) ? null : out;
}

/** Where a dragged picture can land: before a line of the note, or in a gap of a gallery. */
export type DropTarget =
  | { kind: "line"; line: number }
  /** `line` is the gallery's first line; `gap` is the number of its pictures before the gap (0 to all). */
  | { kind: "gap"; line: number; gap: number };

type DragSource = { kind: "single" } | { kind: "gallery"; run: ImageRun };

/** What is dragged: a single picture Move up/down can move, or a picture of a gallery. Null otherwise. */
function dragSource(lines: readonly string[], at: PictureRef, g: Galleries): DragSource | null {
  if (at.line < editorBodyStart(lines) || at.line >= lines.length) return null;
  if (at.index < 0 || at.index >= findEmbedSpans(lines[at.line]).length) return null;
  const run = runAt([...lines], at.line, g);
  if (run) return { kind: "gallery", run };
  return movable(lines, at, g) && chunks(lines).some((c) => c.start <= at.line && at.line <= c.end) ? { kind: "single" } : null;
}

/** Whether the picture can be dragged to another place: a single picture, as Move up/down, or a gallery picture. */
export function canDragPicture(lines: readonly string[], at: PictureRef, g: Galleries): boolean {
  return dragSource(lines, at, g) !== null;
}

/** Every place to try: before each block and heading, after the last block, and each gap of each gallery. */
function candidates(lines: readonly string[], at: PictureRef, g: Galleries, src: DragSource): DropTarget[] {
  const starts = new Set<number>();
  const fence = fenceTracker();
  const all = chunks(lines);
  for (const c of all) starts.add(c.start);
  for (let i = 0; i < lines.length; i++) {
    const wasOpen = fence.open;
    fence.line(lines[i]);
    if (!wasOpen && !fence.open && i >= editorBodyStart(lines) && /^#{1,6}\s/.test(lines[i])) starts.add(i);
  }
  // The end: just after the last block, so blank lines at the very end stay there.
  if (all.length) starts.add(all[all.length - 1].end + 1);
  const out: DropTarget[] = [...starts].sort((a, b) => a - b).map((line) => ({ kind: "line", line }));
  // A picture that stands alone (floated, centred, pw:solo) would not join a gallery.
  const own = parseImageLine(lines[at.line], true)?.[0];
  if (g && !(src.kind === "single" && own && standsAlone(own.params))) {
    for (const run of findImageRuns([...lines], g.sameLine)) {
      for (let gap = 0; gap <= run.embeds.length; gap++) out.push({ kind: "gap", line: run.startLine, gap });
    }
  }
  return out;
}

/** The note after dropping the picture at `target`, with the line it is on; null when nothing changes. */
function drop(lines: readonly string[], at: PictureRef, g: Galleries, src: DragSource, target: DropTarget): { lines: string[]; line: number } | null {
  const text = lines[at.line];
  const span = findEmbedSpans(text)[at.index];
  const embed = text.slice(span.from, span.to);
  let out: { lines: string[]; line: number };
  if (target.kind === "line") {
    if (src.kind === "single") return moveLine(lines, at, g, target.line);
    const { rest, map } = cutPicture(lines, at, src.run);
    out = setDown(rest, target.line > at.line ? map(target.line) : target.line, embed);
  } else {
    const run = g ? findImageRuns([...lines], g.sameLine).find((r) => r.startLine === target.line) : undefined;
    if (!run || target.gap < 0 || target.gap > run.embeds.length) return null;
    // Put the picture in first, then take it out of where it was, found again in the changed note.
    const before = target.gap < run.embeds.length ? pictureInBlock(lines, run.startLine, run.endLine, target.gap) : null;
    const after = target.gap > 0 ? pictureInBlock(lines, run.startLine, run.endLine, target.gap - 1) : null;
    const added = [...lines];
    let from = at;
    let line: number;
    if (after && before && after.line === before.line) {
      // Between two pictures sharing a line: on that line, between them.
      const end = findEmbedSpans(added[after.line])[after.index].to;
      added[after.line] = `${added[after.line].slice(0, end)} ${embed}${added[after.line].slice(end)}`;
      line = after.line;
      if (at.line === after.line && at.index > after.index) from = { line: at.line, index: at.index + 1 };
    } else {
      // Otherwise on a line of its own, after the line of the picture before it (or before the first).
      line = after ? after.line + 1 : before!.line;
      added.splice(line, 0, embed);
      if (at.line >= line) from = { line: at.line + 1, index: at.index };
    }
    if (src.kind === "single") {
      const { rest, map } = liftLine(added, from, g);
      out = { lines: rest, line: line > from.line ? map(line) : line };
    } else {
      const own = runAt(added, from.line, g);
      if (!own) return null;
      const { rest, map } = cutPicture(added, from, own);
      out = { lines: rest, line: line > from.line ? map(line) : line };
    }
  }
  return same(out.lines, lines) ? null : out;
}

/** The note with a gallery picture cut out of its gallery; `map` gives where a later line is now. */
function cutPicture(lines: readonly string[], at: PictureRef, run: ImageRun): { rest: string[]; map: (i: number) => number } {
  const { gallery } = cutOut(lines, run, at);
  const removed = run.endLine - run.startLine + 1 - gallery.length;
  return { rest: replaceLines(lines, run.startLine, run.endLine, gallery), map: (i) => (i > at.line ? i - removed : i) };
}

/**
 * The places the dragged picture can be dropped, leaving out any where the drop would change nothing
 * (just above or below a single picture, or either side of a gallery picture in its own gallery):
 * - before a line: between two blocks (paragraphs, galleries, pictures, lists, quotes, whole code
 *   blocks), before a heading, or after the last block. The picture lands on its own line with a blank
 *   line on each side.
 * - in a gap of a gallery: it joins the gallery there as one more embed. Not for a single picture that
 *   stands alone (floated, centred or pw:solo), which would not join it.
 * Empty when the picture cannot be dragged (a collage, list, quote or code picture, or one sharing its
 * line with text).
 */
export function dropTargets(lines: readonly string[], at: PictureRef, g: Galleries): DropTarget[] {
  const src = dragSource(lines, at, g);
  if (!src) return [];
  return candidates(lines, at, g, src).filter((t) => drop(lines, at, g, src, t) !== null);
}

/**
 * Drop the dragged picture at `target` (one of `dropTargets`), with the line it is on afterwards.
 * Only that picture's embed moves. Null when it cannot be dragged there or nothing would change.
 */
export function dropPicture(lines: readonly string[], at: PictureRef, g: Galleries, target: DropTarget): { lines: string[]; line: number } | null {
  const src = dragSource(lines, at, g);
  if (!src) return null;
  const known = candidates(lines, at, g, src).some((t) => t.kind === target.kind && t.line === target.line && (t.kind === "line" || (target.kind === "gap" && t.gap === target.gap)));
  return known ? drop(lines, at, g, src, target) : null;
}

/** A collage a dragged picture can be dropped onto (PAT-156): its first (header) and last line. */
export interface CollageTarget { startLine: number; endLine: number }

/**
 * The collages the dragged picture can be dropped onto: every collage in the note's body that has a
 * layout for one more picture (fewer than `maxCount`). Empty when the picture cannot be dragged.
 */
export function collageDropTargets(lines: readonly string[], at: PictureRef, g: Galleries, maxCount: number): CollageTarget[] {
  if (!dragSource(lines, at, g)) return [];
  const out: CollageTarget[] = [];
  const copy = [...lines];
  const fence = fenceTracker();
  for (let i = 0; i < lines.length; i++) {
    const wasOpen = fence.open;
    fence.line(lines[i]);
    if (wasOpen || fence.open || i < editorBodyStart(lines) || !isCollageHeader(lines[i])) continue;
    const b = readBlockLines(copy, i, g?.sameLine ?? false);
    if (b?.kind !== "collage" || b.startLine !== i) continue;
    if (findEmbedSpans(lines.slice(b.startLine, b.endLine + 1).join("\n")).length < maxCount) out.push({ startLine: b.startLine, endLine: b.endLine });
    i = b.endLine;
  }
  return out;
}

/**
 * The note after moving the dragged picture onto a collage, as the editor's draft of that collage says
 * (PAT-156): the collage's lines become `collageText`, and the picture leaves its old place, cut out as a
 * drag cuts it. The picture leaves only if `collageText` still holds `embed` (the user may have removed
 * it from the draft); the collage is written either way. Null if the picture or the collage is no longer
 * where they were, or nothing would change.
 */
export function moveIntoCollage(lines: readonly string[], at: PictureRef, g: Galleries, collage: CollageTarget, collageText: string, embed: string): string[] | null {
  const src = dragSource(lines, at, g);
  const b = readBlockLines([...lines], collage.startLine, g?.sameLine ?? false);
  if (!src || b?.kind !== "collage" || b.startLine !== collage.startLine || b.endLine !== collage.endLine) return null;
  if (at.line >= collage.startLine && at.line <= collage.endLine) return null;
  const moves = findEmbedSpans(collageText).some((s) => s.text === embed);
  const lift = (from: readonly string[]) => (src.kind === "single" ? liftLine(from, at, g).rest : cutPicture(from, at, src.run).rest);
  const write = (from: readonly string[]) => replaceLines(from, collage.startLine, collage.endLine, collageText.split("\n"));
  // The later of the two is changed first, so the earlier one's lines stay where they were.
  const out = !moves ? write(lines) : at.line > collage.endLine ? write(lift(lines)) : lift(write(lines));
  return same(out, lines) ? null : out;
}

/**
 * The note's lines with the picture `at` removed from its gallery or collage; null for a single picture.
 * Only the embed goes, never the file. A gallery left with one picture is that picture alone. A collage
 * whose layout no longer fits switches to Auto, as the editor's Remove does, and a collage left with
 * one picture becomes that picture, out of the callout (PAT-141).
 */
export function removeFromBlock(lines: readonly string[], at: PictureRef, galleries: Galleries, countOf: TemplateCount): string[] | null {
  const copy = [...lines];
  if (at.line < editorBodyStart(copy) || at.line >= copy.length) return null;
  if (at.index < 0 || at.index >= findEmbedSpans(copy[at.line]).length) return null;
  const block = readBlockLines(copy, at.line, galleries?.sameLine ?? false);
  if (block?.kind === "collage") {
    const text = copy.slice(block.startLine, block.endLine + 1).join("\n");
    const after = removePicture(text, indexInBlock(copy, block.startLine, at), countOf);
    const left = findEmbedSpans(after);
    const by = left.length === 1 ? [after.slice(left[0].from, left[0].to)] : after.split("\n");
    return replaceLines(copy, block.startLine, block.endLine, by);
  }
  const run = runAt(copy, at.line, galleries);
  if (!run) return null;
  return replaceLines(copy, run.startLine, run.endLine, cutOut(copy, run, at).gallery);
}

/**
 * The note's lines after `action` on the picture `at`, or null when the action does not apply there
 * (so it is not offered). The lines passed in are never changed.
 */
export function applyPictureAction(lines: readonly string[], at: PictureRef, action: PictureAction, galleries: Galleries): string[] | null {
  const copy = [...lines];
  if (at.line < editorBodyStart(copy) || at.line >= copy.length) return null;
  if (at.index < 0 || at.index >= findEmbedSpans(copy[at.line]).length) return null;
  switch (action) {
    case "split": return split(copy, at, galleries);
    case "takeOut": return takeOut(copy, at, galleries);
    case "moveToStart": return moveInGallery(copy, at, galleries, "start");
    case "moveToEnd": return moveInGallery(copy, at, galleries, "end");
    case "joinAbove": return join(copy, at, galleries, -1);
    case "joinBelow": return join(copy, at, galleries, 1);
    case "moveUp": return move(copy, at, galleries, -1)?.lines ?? null;
    case "moveDown": return move(copy, at, galleries, 1)?.lines ?? null;
  }
}

/**
 * The actions that apply to the picture, each with the note's lines after it. An action whose result is
 * the same as an earlier one's is left out (splitting before a gallery's last picture is taking it out).
 */
export function pictureActions(lines: readonly string[], at: PictureRef, galleries: Galleries, only: readonly PictureAction[] = ALL_ACTIONS): { action: PictureAction; lines: string[] }[] {
  const out: { action: PictureAction; lines: string[] }[] = [];
  const seen = new Set<string>();
  // Move out is tried before Split, so where they give the same note the one dropped is the Split.
  // `only` is applied first, so an action left out never hides one that is kept.
  for (const action of ALL_ACTIONS) {
    if (!only.includes(action)) continue;
    const result = applyPictureAction(lines, at, action, galleries);
    if (!result) continue;
    const key = result.join("\n");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ action, lines: result });
  }
  // Shown from the smallest change to the largest: moves within the block, then the ones that change
  // which pictures make up a block (Move out, Split, Join). Edit and Remove follow, in the menu.
  return out.sort((a, b) => MENU_ORDER.indexOf(a.action) - MENU_ORDER.indexOf(b.action));
}

const ALL_ACTIONS: readonly PictureAction[] = ["takeOut", "split", "moveToStart", "moveToEnd", "joinAbove", "joinBelow", "moveUp", "moveDown"];

/**
 * The actions the picture menu offers (PAT-157): those that change which pictures make up a block.
 * Moves (up, down, to the start or end of a gallery, out of it) are left to dragging the picture by its
 * grip, and to their commands.
 */
export const MENU_ACTIONS: readonly PictureAction[] = ["split", "joinAbove", "joinBelow"];

const MENU_ORDER: readonly PictureAction[] = ["moveToStart", "moveToEnd", "moveUp", "moveDown", "takeOut", "split", "joinAbove", "joinBelow"];

/** What kind of block the picture is in, for wording the actions. */
export function pictureBlockKind(lines: readonly string[], at: PictureRef, galleries: Galleries): "collage" | "gallery" | "single" {
  const copy = [...lines];
  const block = readBlockLines(copy, at.line, galleries?.sameLine ?? false);
  if (block?.kind === "collage") return "collage";
  return runAt(copy, at.line, galleries) ? "gallery" : "single";
}

/** The smallest replacement that turns `before` into `after`: one change for the editor, so one undo step. */
export function textChange(before: string, after: string): { from: number; to: number; insert: string } | null {
  if (before === after) return null;
  let start = 0;
  const max = Math.min(before.length, after.length);
  while (start < max && before[start] === after[start]) start++;
  let endB = before.length, endA = after.length;
  while (endB > start && endA > start && before[endB - 1] === after[endA - 1]) { endB--; endA--; }
  return { from: start, to: endB, insert: after.slice(start, endA) };
}
