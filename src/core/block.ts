// Pure: the kinds of block, which collage or gallery a line of the note belongs to and what its text says, where
// a block that is open in a dialog or the popover is after the note changed, and where the cursor goes beside a
// block or onto a drawn one. No DOM, no Obsidian imports.
import { isQuoted, parseCollageHeader } from "./header.ts";
import { headerOverrides, type CollageOverrides } from "./overrides.ts";
import { type Note, type NoteIndex, readNote } from "./noteIndex.ts";
import { findEmbedSpans, type EmbedSpan } from "./params.ts";

/** The kinds of block Patchwork draws. A new kind is added here first (PAT-167). */
export const BLOCK_KINDS = ["collage", "gallery"] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

export interface BlockLines {
  kind: BlockKind;
  /** Zero-based first and last line of the block (inclusive). */
  startLine: number;
  endLine: number;
  /** Collage template id, or null for auto (always null for a gallery). */
  templateId: string | null;
}

/**
 * The block containing `lineIndex`: a collage callout (the line is in its quote block, whose first
 * line is a collage header) or an auto-gallery run. Null if the line is in neither.
 */
export function readBlockLines(note: Note, lineIndex: number, sameLine = false): BlockLines | null {
  const index = readNote(note);
  if (isQuoted(index.lines[lineIndex])) {
    const c = index.collageAt(lineIndex);
    return c ? { kind: "collage", startLine: c.start, endLine: c.end, templateId: c.header.templateId } : null;
  }
  const run = index.galleryAt(lineIndex, sameLine);
  return run ? { kind: "gallery", startLine: run.startLine, endLine: run.endLine, templateId: null } : null;
}

/**
 * Where to put the cursor when a picture in the block on lines `startLine` to `endLine` is opened in the
 * lightbox (PAT-191): outside the block, never in it (a collage would show its lines), on the side nearer
 * the picture. Above, the end of the nearest line with text; below, the start of the nearest line with
 * text. Blank lines are passed over, because text typed on the blank line next to a gallery would join its
 * paragraph and stop it being a gallery. A side that is frontmatter, past the note's ends or part of
 * another block is skipped; null when neither side will do.
 */
export function cursorBesideBlock(
  note: Note, startLine: number, endLine: number, nearTop: boolean, sameLine = false,
): { line: number; ch: number } | null {
  const index = readNote(note);
  const { lines } = index;
  const blank = (i: number) => lines[i].trim() === "";
  const free = (i: number) => i >= index.bodyStart && i < lines.length && !readBlockLines(index, i, sameLine);
  let above = startLine - 1;
  while (above >= 0 && blank(above)) above--;
  let below = endLine + 1;
  while (below < lines.length && blank(below)) below++;
  const up = free(above) ? { line: above, ch: lines[above].length } : null;
  const down = free(below) ? { line: below, ch: 0 } : null;
  const [first, second] = nearTop ? [up, down] : [down, up];
  if (first) return first;
  return second;
}

/** What the editor dialog and the settings popover work from: a block's kind and text, and what its text says. */
export interface BlockInfo {
  kind: BlockKind;
  text: string;
  /** Collage template id, or null for auto (always null for a gallery). */
  templateId: string | null;
  spans: EmbedSpan[];
  /** A collage's own setting overrides, from its header (always empty for a gallery). */
  overrides: CollageOverrides;
}

/** A block's details from its text: a collage's header is its first line. */
export function describeBlock(kind: BlockInfo["kind"], text: string): BlockInfo {
  const header = kind === "collage" ? text.split("\n")[0] : "";
  return {
    kind,
    text,
    templateId: parseCollageHeader(header)?.templateId ?? null,
    spans: findEmbedSpans(text),
    overrides: headerOverrides(header),
  };
}

/** The block containing `lineIndex`, with its lines and details; null if the line is in none. */
export function blockAt(note: Note, lineIndex: number, sameLine = false): (BlockInfo & BlockLines) | null {
  const index = readNote(note);
  const r = readBlockLines(index, lineIndex, sameLine);
  if (!r) return null;
  return { ...describeBlock(r.kind, index.lines.slice(r.startLine, r.endLine + 1).join("\n")), startLine: r.startLine, endLine: r.endLine };
}

/**
 * Where the block at `pos` is after any change to the note, for every view that keeps a block open (the
 * editor dialog and the settings popover). `mapPos` is the editor's own mapping of positions through the
 * change. It is kept on the side before an insert at `pos` (assoc -1), so a block rewritten whole still
 * starts where it did, and followBlock then checks the result.
 */
export function followChange(before: string | NoteIndex, pos: number, after: string | NoteIndex, mapPos: (pos: number, assoc: -1 | 1) => number, sameLine: boolean): number {
  return followBlock(before, pos, after, mapPos(pos, -1), sameLine);
}

/**
 * Where a block starts once its text from `from` was replaced with `replacement`. The text added in front of
 * a block is only blank lines (the padding Convert adds), which a block never starts with. Set after the
 * dialog's own edits, because followBlock cannot tell a rewritten block from an untouched copy elsewhere.
 */
export function startAfterReplace(from: number, replacement: string): number {
  return from + replacement.length - replacement.replace(/^\n+/, "").length;
}

/**
 * Where the block that was at `pos` in `before` is in `after`. `mapped` is the editor's own mapping of
 * `pos`, which can land on another block when a change arrives as a text diff (the file was edited
 * elsewhere): if a different block with the original images exists, that one is ours. When the block's
 * own images changed there is no such match and `mapped` stands.
 */
export function followBlock(before: string | NoteIndex, pos: number, after: string | NoteIndex, mapped: number, sameLine = false): number {
  const read = (text: string | NoteIndex) => (typeof text === "string" ? readNote(text.split("\n")) : text);
  const ownBlockAt = (index: NoteIndex, line: number) => {
    const r = readBlockLines(index, line, sameLine);
    if (!r) return null;
    const own = index.lines.slice(r.startLine, r.endLine + 1);
    // A collage's header holds its settings, which we rewrite: it is identified by what follows.
    return { start: r.startLine, end: r.endLine, whole: own.join("\n"), body: (r.kind === "collage" ? own.slice(1) : own).join("\n") };
  };
  const lineOf = ({ lines }: NoteIndex, at: number) => {
    let line = 0;
    for (let left = at; line < lines.length - 1 && left > lines[line].length; line++) left -= lines[line].length + 1;
    return line;
  };
  const old = read(before);
  const was = ownBlockAt(old, lineOf(old, pos));
  if (!was || !was.body) return mapped;
  const index = read(after);
  const { lines } = index;
  const near = lineOf(index, mapped);
  if (ownBlockAt(index, near)?.body === was.body) return mapped;
  const found = new Map<number, string>();
  for (let i = 0; i < lines.length; i++) {
    const b = ownBlockAt(index, i);
    if (!b) continue;
    if (b.body === was.body) found.set(b.start, b.whole);
    i = b.end;
  }
  const exact = [...found].filter(([, whole]) => whole === was.whole);
  const starts = (exact.length ? exact : [...found]).map(([start]) => start);
  if (!starts.length) return mapped;
  const best = starts.reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a));
  return lines.slice(0, best).reduce((n, l) => n + l.length + 1, 0);
}

/**
 * Whether a cursor or selection is in a gallery, its ends included. The lines next to it do not count
 * (PAT-135). In Live Preview a gallery with the cursor in it stays drawn and is outlined; its lines show
 * only when asked for (PAT-142).
 */
export function touches(ranges: readonly { from: number; to: number }[], from: number, to: number): boolean {
  return ranges.some((r) => r.from <= to && r.to >= from);
}

/** A drawn block as lines (0-based, inclusive) and positions in the note. */
export interface DrawnBlock { startLine: number; endLine: number; from: number; to: number }

/**
 * Where a cursor moved by Up or Down should stop instead: a drawn block is one widget, which the editor
 * moves over, so a move from the line just before (or after) a block to the line just past it lands on
 * the block's near end. Null when the move did not jump over a block (PAT-142).
 */
export function stepOntoBlock(fromLine: number, toLine: number, blocks: readonly DrawnBlock[]): number | null {
  for (const b of blocks) {
    if (fromLine === b.startLine - 1 && toLine === b.endLine + 1) return b.from;
    if (fromLine === b.endLine + 1 && toLine === b.startLine - 1) return b.to;
  }
  return null;
}
