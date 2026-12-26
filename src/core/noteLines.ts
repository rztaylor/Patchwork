// Pure: where pictures are in a note's lines, and the line surgery that regrouping, moving and
// dragging pictures share: cutting a picture out of a gallery, lifting a single picture's line and
// setting it down elsewhere with blank lines around it. No DOM, no Obsidian imports.
import { editorBodyStart } from "./frontmatter.ts";
import { isQuoted } from "./header.ts";
import { fenceTracker, findEmbedSpans, findImageRuns, type ImageRun, parseImageLine } from "./params.ts";

/** A picture in the note: its line (zero-based) and which embed on that line it is. */
export interface PictureRef { line: number; index: number }

/** Auto-gallery detection as set (`null` when galleries are off: then nothing can be split or joined). */
export type Galleries = { sameLine: boolean } | null;

export const blank = (line: string | undefined) => line !== undefined && line.trim() === "";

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
export function indexInBlock(lines: readonly string[], start: number, at: PictureRef): number {
  let n = at.index;
  for (let line = start; line < at.line; line++) n += findEmbedSpans(lines[line]).length;
  return n;
}

export const runAt = (lines: readonly string[], line: number, g: Galleries): ImageRun | undefined =>
  g ? findImageRuns(lines, g.sameLine).find((r) => r.startLine <= line && line <= r.endLine) : undefined;

/**
 * The lines of a gallery with a break before each picture numbered in `cuts` (counted within the run):
 * a blank line, after breaking the line in two where the picture shares it with the one before.
 */
export function cutRun(lines: readonly string[], run: ImageRun, cuts: number[]): string[] {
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

export const replaceLines = (lines: readonly string[], start: number, end: number, by: string[]): string[] =>
  [...lines.slice(0, start), ...by, ...lines.slice(end + 1)];

/**
 * The gallery's lines without the picture `at`, and the picture's embed. A picture sharing a line is
 * cut out of it, the pictures either side joined by a space; a line left empty goes.
 */
export function cutOut(lines: readonly string[], run: ImageRun, at: PictureRef): { gallery: string[]; picture: string } {
  const text = lines[at.line];
  const span = findEmbedSpans(text)[at.index];
  const left = text.slice(0, span.from).trimEnd();
  const right = text.slice(span.to).trimStart();
  const rest = left && right ? `${left} ${right}` : left || right;
  const gallery = lines.slice(run.startLine, run.endLine + 1);
  gallery.splice(at.line - run.startLine, 1, ...(rest.trim() ? [rest] : []));
  return { gallery, picture: text.slice(span.from, span.to) };
}

/** The picture's own block for joining and moving: its gallery, or its line when the line holds only pictures. */
export function ownBlock(lines: readonly string[], at: PictureRef, g: Galleries): { start: number; end: number; single: boolean } | null {
  const run = runAt(lines, at.line, g);
  if (run) return { start: run.startLine, end: run.endLine, single: false };
  if (isQuoted(lines[at.line]) || !parseImageLine(lines[at.line] ?? "", true)) return null;
  return { start: at.line, end: at.line, single: true };
}

/** The first and last line of each block of the note's body: lines with no blank line between them, or a whole code fence. */
export function chunks(lines: readonly string[]): { start: number; end: number }[] {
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
 * Whether the picture can be moved on its own (Move up/down, or dragged): a line holding only that
 * picture, in no gallery, quote, list, code block or the properties.
 */
export function movable(lines: readonly string[], at: PictureRef, g: Galleries): boolean {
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
export function liftLine(lines: readonly string[], at: PictureRef, g: Galleries): { rest: string[]; map: (i: number) => number } {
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
export function setDown(rest: readonly string[], at: number, text: string): { lines: string[]; line: number } {
  const insertAt = Math.max(0, Math.min(rest.length, at));
  const piece = [text];
  if (insertAt > 0 && !blank(rest[insertAt - 1])) piece.unshift("");
  if (insertAt < rest.length && !blank(rest[insertAt])) piece.push("");
  return { lines: [...rest.slice(0, insertAt), ...piece, ...rest.slice(insertAt)], line: insertAt + (piece[0] === "" ? 1 : 0) };
}

export const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((l, i) => l === b[i]);

/**
 * The note `after` a picture left it, with a blank first line if the picture was all that stood above a
 * divider: `---` on the first line would start the note's properties, hiding what follows it (PAT-213).
 */
export function keepDivider(before: readonly string[], after: { lines: string[]; line: number }): { lines: string[]; line: number } {
  if (editorBodyStart(before) > 0 || editorBodyStart(after.lines) === 0) return after;
  return { lines: ["", ...after.lines], line: after.line + 1 };
}

/**
 * The picture's line moved to just before line `to` of the note as it is now (`to` may be the line
 * count: the end). It lands with a blank line on each side, so it joins nothing, and where it was the
 * lines left behind are kept apart if they would otherwise become one gallery. Null when nothing changes.
 */
export function moveLine(lines: readonly string[], at: PictureRef, g: Galleries, to: number): { lines: string[]; line: number } | null {
  const { rest, map } = liftLine(lines, at, g);
  const out = keepDivider(lines, setDown(rest, to > at.line ? map(to) : to, lines[at.line]));
  return same(out.lines, lines) ? null : out;
}

/** The note with a gallery picture cut out of its gallery; `map` gives where a later line is now. */
export function cutPicture(lines: readonly string[], at: PictureRef, run: ImageRun): { rest: string[]; map: (i: number) => number } {
  const { gallery } = cutOut(lines, run, at);
  const removed = run.endLine - run.startLine + 1 - gallery.length;
  return { rest: replaceLines(lines, run.startLine, run.endLine, gallery), map: (i) => (i > at.line ? i - removed : i) };
}
