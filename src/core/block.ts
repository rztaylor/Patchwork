// Pure: the kinds of block, which collage or gallery a line of the note belongs to and what its text says, where
// a block that is open in a dialog or the popover is after the note changed, and where the cursor goes beside a
// block or onto a drawn one. No DOM, no Obsidian imports.
import { isQuoted, parseCollageHeader, splitHeader } from "./header.ts";
import { headerOverrides, type CollageOverrides } from "./overrides.ts";
import type { NoteIndex } from "./noteIndex.ts";
import { findEmbedSpans, type EmbedSpan } from "./embed.ts";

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
export function readBlockLines(index: NoteIndex, lineIndex: number, sameLine = false): BlockLines | null {
  if (isQuoted(index.lines[lineIndex])) {
    const c = index.collageAt(lineIndex);
    return c ? { kind: "collage", startLine: c.start, endLine: c.end, templateId: c.header.templateId } : null;
  }
  const run = index.galleryAt(lineIndex, sameLine);
  return run ? { kind: "gallery", startLine: run.startLine, endLine: run.endLine, templateId: null } : null;
}

/**
 * Where to put the cursor when a picture in the block on lines `startLine` to `endLine` is opened in the
 * lightbox (PAT-191): outside the block, never in it, on the side nearer the picture. Above, the end of the nearest line with text; below, the start of the nearest line with
 * text. Blank lines are passed over, because text typed on the blank line next to a gallery would join its
 * paragraph and stop it being a gallery. A side that is frontmatter, past the note's ends or part of
 * another block is skipped; null when neither side will do.
 */
export function cursorBesideBlock(
  index: NoteIndex, startLine: number, endLine: number, nearTop: boolean, sameLine = false,
): { line: number; ch: number } | null {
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

/** The pictures of a block's text that it shows: all but those in a collage's title, which is hidden (PAT-257). */
export function shownPictures(kind: BlockKind, text: string): EmbedSpan[] {
  const spans = findEmbedSpans(text);
  if (kind !== "collage") return spans;
  const title = splitHeader(text).header.length;
  return spans.filter((s) => s.from >= title);
}

/** The block containing `lineIndex`, with its lines and details; null if the line is in none. */
export function blockAt(index: NoteIndex, lineIndex: number, sameLine = false): (BlockInfo & BlockLines) | null {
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
export function followChange(before: NoteIndex, pos: number, after: NoteIndex, mapPos: (pos: number, assoc: -1 | 1) => number, sameLine: boolean): number {
  return followBlock(before, pos, after, mapPos(pos, -1), sameLine);
}

/**
 * As followChange, for an Undo or Redo; null when it took the block away, or it cannot be told which block it is
 * now. The block is where its text went, also when it now has other pictures and another block has the ones it
 * had: Undo of a Convert or a Split (PAT-238). A drag is one change over every block it passes, so blocks in it are
 * told apart by what they hold.
 */
export function followHistory(before: NoteIndex, pos: number, after: NoteIndex, mapPos: (pos: number, assoc: -1 | 1) => number, sameLine: boolean): number | null {
  const old = blockTexts(before, sameLine), now = blockTexts(after, sameLine);
  const was = old.find((b) => pos >= b.from && pos <= b.to);
  if (!was) return mapPos(pos, -1);
  const found = new Map<BlockText, BlockText>();
  for (const b of old) {
    // Untouched, or changed within itself: all its text became, with anything else replaced with it, is in one block.
    const from = mapPos(b.from, -1), to = mapPos(b.to, 1);
    const same = now.find((n) => n.from === mapPos(b.from, 1) && n.to === mapPos(b.to, -1) && n.whole === b.whole)
      ?? now.find((n) => from < to && n.from <= from && n.to >= to);
    if (same) found.set(b, same);
  }
  const left = () => ({ o: old.filter((b) => !found.has(b)), n: now.filter((b) => ![...found.values()].includes(b)) });
  const kin = (a: BlockText, b: BlockText) => holds(a.pictures, b.pictures) || holds(b.pictures, a.pictures);
  const all = left();
  // The others by their text, then by their pictures alone: blocks alike keep their order.
  for (const key of ["whole", "body"] as const) {
    const { o, n } = left();
    for (const b of o) {
      const like = n.filter((x) => x[key] === b[key]), mine = o.filter((x) => x[key] === b[key]);
      if (like.length === mine.length) found.set(b, like[mine.indexOf(b)]);
    }
  }
  // The one in its place among them, as a drag moves a picture, not a block; not known if their number changed.
  const byOrder = all.o.length === all.n.length ? all.n[all.o.indexOf(was)] : undefined;
  let is = found.get(was);
  if (!is) {
    // Its pictures changed with others around it: it is the one block that has all it had, or only what it had.
    const { o, n } = left(), may = n.filter((b) => kin(b, was));
    if (o.some((b) => b !== was && may.some((x) => kin(b, x)))) is = may.find((b) => b === byOrder);
    // Split into parts, it is the first of them.
    else if (may.length === 1 || holds(was.pictures, may.flatMap((b) => b.pictures))) is = may[0];
  }
  // Where the order says another block that it could be too, it cannot be told.
  return !is || (byOrder && byOrder !== is && kin(byOrder, was)) ? null : is.from;
}

/** Whether `a` has every picture of `b`, each as many times. */
function holds(a: readonly string[], b: readonly string[]): boolean {
  const rest = [...a];
  return b.every((p) => rest.includes(p) && rest.splice(rest.indexOf(p), 1));
}

/** A block's place in the note's text, that text, its lines without a collage's header, which holds settings, and its pictures' links. */
interface BlockText { from: number; to: number; whole: string; body: string; pictures: string[] }

/** Every block of the note, in order. */
function blockTexts(index: NoteIndex, sameLine: boolean): BlockText[] {
  const { lines } = index, out: BlockText[] = [];
  for (let i = 0, from = 0; i < lines.length; i++) {
    const b = readBlockLines(index, i, sameLine);
    const end = b ? b.endLine : i, whole = lines.slice(i, end + 1).join("\n");
    if (b) {
      const body = b.kind === "collage" ? whole.slice(lines[i].length) : whole;
      out.push({ from, to: from + whole.length, whole, body, pictures: findEmbedSpans(body).map((s) => s.embed.target) });
    }
    from += whole.length + 1;
    i = end;
  }
  return out;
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
export function followBlock(before: NoteIndex, pos: number, after: NoteIndex, mapped: number, sameLine = false): number {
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
  const was = ownBlockAt(before, lineOf(before, pos));
  if (!was || !was.body) return mapped;
  const { lines } = after;
  const near = lineOf(after, mapped);
  if (ownBlockAt(after, near)?.body === was.body) return mapped;
  const found = new Map<number, string>();
  for (let i = 0; i < lines.length; i++) {
    const b = ownBlockAt(after, i);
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
 * Whether a cursor or selection is in a block, its ends included. The lines next to it do not count
 * (PAT-135). In Live Preview a block with the cursor in it stays drawn and is outlined; its lines show
 * only when asked for (PAT-142, PAT-284).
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

/**
 * What to add at the end of the note so that there is a line to write on below a block, from the text `after`
 * the block (PAT-283); null when the note goes on. A blank line is left between, because text on the line
 * straight after a block's lines joins it: a gallery would stop being one.
 */
export function lineBelow(after: string): string | null {
  return after === "" ? "\n\n" : after === "\n" ? "\n" : null;
}
