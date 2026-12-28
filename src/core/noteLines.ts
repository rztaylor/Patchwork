// Pure: where pictures are in a note's lines, and the line surgery that regrouping, moving and
// dragging pictures share: cutting a picture out of a gallery, lifting a single picture's line and
// setting it down elsewhere with blank lines around it. No DOM, no Obsidian imports.
import { editorBodyStart } from "./frontmatter.ts";
import { isQuoted, onlyQuoteMarkers } from "./header.ts";
import { NoteIndex } from "./noteIndex.ts";
import { isParagraphLine, lineKinds } from "./noteStructure.ts";
import { findEmbedSpans, isImageTarget, parseImageLine, targetFile } from "./embed.ts";
import type { ImageRun } from "./galleryRuns.ts";

/** A picture in the note: its line (zero-based) and which embed on that line it is. */
export interface PictureRef { line: number; index: number }

/** Auto-gallery detection as set (`null` when galleries are off: then nothing can be split or joined). */
export type Galleries = { sameLine: boolean } | null;

/** A gallery's first and last line. */
export type RunLines = Pick<ImageRun, "startLine" | "endLine">;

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

/**
 * The picture written in lines `start` to `end` that a drawn one stands for: number `n` of `drawn`, the links of
 * everything drawn there, in note order. It goes by its link, and by its order among pictures with the same link,
 * because the page and the note do not hold the same pictures: a missing file or a video is drawn as a box, and a
 * link in a comment is not drawn. A link the page spells in a way of its own (a `file:///` address) goes by its
 * number, if as many pictures are drawn as written. Null where that leaves any doubt, so nothing acts on another picture.
 */
export function writtenPicture(lines: readonly string[], start: number, end: number, drawn: readonly string[], n: number): PictureRef | null {
  const link = drawn[n];
  if (link === undefined || !isImageTarget(link)) return null;
  const written = lines.slice(start, end + 1).flatMap((text, i) =>
    findEmbedSpans(text).map(({ embed }, index) => ({ at: { line: start + i, index }, file: targetFile(embed.target) })));
  const file = targetFile(link);
  const named = written.filter((w) => w.file === file);
  const among = named.length ? named : written;
  const counts = named.length ? (l: string) => targetFile(l) === file : isImageTarget;
  if (drawn.filter(counts).length !== among.length) return null;
  return among[drawn.slice(0, n).filter(counts).length].at;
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

/** The gallery line `line` is in; none while galleries are off. */
export const runAt = (index: NoteIndex, line: number, g: Galleries): ImageRun | undefined =>
  g ? index.galleryAt(line, g.sameLine) : undefined;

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
 * A line without its `index`-th picture, what stood either side joined by a space. The indentation or quote marker
 * the line starts with stays as written, so the line stays in the list item or quote it is in (PAT-273).
 */
export function cutEmbed(text: string, index: number): string {
  const span = findEmbedSpans(text)[index];
  const before = text.slice(0, span.from);
  const right = text.slice(span.to).trimStart();
  if (onlyQuoteMarkers(before)) return before + right;
  return right ? `${before.trimEnd()} ${right}` : before.trimEnd();
}

/**
 * The gallery's lines without the picture `at`, and the picture's embed. A picture sharing a line is
 * cut out of it; a line left empty goes.
 */
export function cutOut(lines: readonly string[], run: RunLines, at: PictureRef): { gallery: string[]; picture: string } {
  const text = lines[at.line];
  const span = findEmbedSpans(text)[at.index];
  const rest = cutEmbed(text, at.index);
  const gallery = lines.slice(run.startLine, run.endLine + 1);
  gallery.splice(at.line - run.startLine, 1, ...(rest.trim() ? [rest] : []));
  return { gallery, picture: text.slice(span.from, span.to) };
}

/** The picture's own block for joining: its gallery, or its line when the line holds only pictures. */
export function ownBlock(index: NoteIndex, at: PictureRef, g: Galleries): { start: number; end: number } | null {
  const { lines } = index;
  const run = runAt(index, at.line, g);
  if (run) return { start: run.startLine, end: run.endLine };
  if (isQuoted(lines[at.line]) || !parseImageLine(lines[at.line] ?? "", true)) return null;
  return { start: at.line, end: at.line };
}

/**
 * Whether the picture can be moved on its own (Move up/down, or dragged): a line holding only that
 * picture, in no gallery, quote, list, code block or the properties.
 */
export function movable(index: NoteIndex, at: PictureRef, g: Galleries): boolean {
  const span = at.index === 0 ? findEmbedSpans(index.lines[at.line] ?? "")[0] : undefined;
  return span !== undefined && movableSpan(index, { line: at.line, from: span.from, to: span.to }, g);
}

/** `movable` for a picture already found, by its characters on its line: the line is not searched for it again. */
export function movableSpan(index: NoteIndex, { line, from, to }: { line: number; from: number; to: number }, g: Galleries): boolean {
  const text = index.lines[line];
  return isParagraphLine(index.editorKinds[line]) && !runAt(index, line, g)
    && blank(text.slice(0, from)) && blank(text.slice(to));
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
  } else if ((above === undefined || blank(above)) && lineKinds(["", below])[1] === "code" && lineKinds([below.trimStart()])[0] === "text") {
    // Text far in under the picture goes on with its paragraph; first in its own, it would be code.
    rest[at.line] = below.trimStart();
  } else if (g && above !== undefined && below !== undefined && !blank(above) && !blank(below)) {
    const after = runAt(new NoteIndex(rest), at.line - 1, g);
    if (after && after.endLine >= at.line) { rest.splice(at.line, 0, ""); shift = -1; }
  }
  return { rest, map: (i) => (i > at.line ? i - 1 - shift : i) };
}

/** The lines that setting `text` down before line `at` of `rest` adds, and where: the text, with a blank line on each side that has none. */
function landing(rest: readonly string[], at: number, text: string): { insertAt: number; piece: string[] } {
  const insertAt = Math.max(0, Math.min(rest.length, at));
  const piece = [text];
  if (insertAt > 0 && !blank(rest[insertAt - 1])) piece.unshift("");
  if (insertAt < rest.length && !blank(rest[insertAt])) piece.push("");
  return { insertAt, piece };
}

/** `text` set down as a line of its own before line `at` of `rest`, with a blank line on each side. */
export function setDown(rest: readonly string[], at: number, text: string): { lines: string[]; line: number } {
  const { insertAt, piece } = landing(rest, at, text);
  return { lines: [...rest.slice(0, insertAt), ...piece, ...rest.slice(insertAt)], line: insertAt + (piece[0] === "" ? 1 : 0) };
}

/**
 * For many places in one note: whether `setDown(rest, at, text)` gives `lines`. The two are compared once, from
 * each end, so asking about a place does not go through the note again.
 */
export function setsDownAs(lines: readonly string[], rest: readonly string[], text: string): (at: number) => boolean {
  let head = 0;
  while (head < rest.length && rest[head] === lines[head]) head++;
  let tail = 0;
  while (tail < rest.length && rest[rest.length - 1 - tail] === lines[lines.length - 1 - tail]) tail++;
  return (at) => {
    const { insertAt, piece } = landing(rest, at, text);
    return rest.length + piece.length === lines.length && insertAt <= head && rest.length - insertAt <= tail
      && piece.every((line, i) => line === lines[insertAt + i]);
  };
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
export function cutPicture(lines: readonly string[], at: PictureRef, run: RunLines): { rest: string[]; map: (i: number) => number } {
  const { gallery } = cutOut(lines, run, at);
  const removed = run.endLine - run.startLine + 1 - gallery.length;
  return { rest: replaceLines(lines, run.startLine, run.endLine, gallery), map: (i) => (i > at.line ? i - removed : i) };
}
