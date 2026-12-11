// Pure: change which pictures belong together, and where a single picture sits in the note. Every
// action only adds or removes blank lines, breaks a line between two pictures, or moves a whole line,
// so the note stays plain markdown. No DOM, no Obsidian imports.
import { removePicture, type TemplateCount } from "./arrange.ts";
import { blankAfter, splitCollage } from "./edit.ts";
import { editorBodyStart } from "./frontmatter.ts";
import { readBlockLines } from "./block.ts";
import { fenceTracker, findEmbedSpans, findImageRuns, parseImageLine, type ImageRun } from "./params.ts";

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

const runAt = (lines: string[], line: number, g: Galleries): ImageRun | undefined =>
  g ? findImageRuns(lines, g.sameLine).find((r) => r.startLine <= line && line <= r.endLine) : undefined;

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
  const own = ownBlock(lines, at, g);
  if (!own?.single || findEmbedSpans(lines[at.line]).length !== 1) return null;
  const all = chunks(lines);
  if (!all.some((c) => c.start <= at.line && at.line <= c.end)) return null; // in the properties, or a code block
  const fence = fenceTracker();
  for (let i = 0; i < at.line; i++) fence.line(lines[i]);
  if (fence.open) return null;

  let near = at.line + dir;
  while (blank(lines[near])) near += dir;
  const target = all.find((c) => c.start <= near && near <= c.end);
  if (!target) return null;
  // The line the picture goes after (moving down) or before (moving up), in the note as it is now.
  const edge = dir > 0 ? target.end : target.start;

  // Take the picture out. Blank lines on both sides become one (none at the start or end of the body);
  // lines above and below that would now form one gallery keep a blank line between them.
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

  // Where it goes in `rest`: after `edge` (down: the old place is above, so indexes shift) or before it.
  let insertAt = dir > 0 ? edge - 1 - shift + 1 : edge;
  insertAt = Math.max(0, Math.min(rest.length, insertAt));
  const piece = [lines[at.line]];
  if (insertAt > 0 && !blank(rest[insertAt - 1])) piece.unshift("");
  if (insertAt < rest.length && !blank(rest[insertAt])) piece.push("");
  const out = [...rest.slice(0, insertAt), ...piece, ...rest.slice(insertAt)];
  if (out.join("\n") === lines.join("\n")) return null;
  return { lines: out, line: insertAt + (piece[0] === "" ? 1 : 0) };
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
export function pictureActions(lines: readonly string[], at: PictureRef, galleries: Galleries): { action: PictureAction; lines: string[] }[] {
  const out: { action: PictureAction; lines: string[] }[] = [];
  const seen = new Set<string>();
  // Move out is tried before Split, so where they give the same note the one dropped is the Split.
  for (const action of ["takeOut", "split", "moveToStart", "moveToEnd", "joinAbove", "joinBelow", "moveUp", "moveDown"] as const) {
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

const MENU_ORDER: readonly PictureAction[] = ["moveToStart", "moveToEnd", "moveUp", "moveDown", "takeOut", "split", "joinAbove", "joinBelow"];

/** Whether an action only moves a picture (its block stays the same pictures), for grouping the menu. */
export function isMoveAction(action: PictureAction): boolean {
  return action === "moveToStart" || action === "moveToEnd" || action === "moveUp" || action === "moveDown";
}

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
