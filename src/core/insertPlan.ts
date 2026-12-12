// Where a new gallery or collage goes when the editor dialog inserts it, and what text replaces what.
// The dialog reads the note and the selection, asks planDraftInsert, and applies the answer as one
// editor change. Pure: no DOM, no Obsidian.
import { padBlock } from "./collage.ts";
import { usedSources, type Placed } from "./draft.ts";
import { placeCollage, safeInsertPosition, widenToCollages, type Position } from "./selection.ts";

import { isQuoted } from "./header.ts";

/** The text between two positions in a note's lines, as an editor's getRange gives it. */
export function rangeText(lines: readonly string[], from: Position, to: Position): string {
  if (from.line === to.line) return lines[from.line].slice(from.ch, to.ch);
  const middle = lines.slice(from.line + 1, to.line);
  return [lines[from.line].slice(from.ch), ...middle, lines[to.line].slice(0, to.ch)].join("\n");
}

/**
 * The selected range the dialog takes images from: widened to whole collages where it touches one, and
 * to whole lines where it starts or ends on a quoted line. With nothing selected it is the cursor.
 */
export function draftSelectionRange(lines: readonly string[], from: Position, to: Position, selected: boolean): { from: Position; to: Position } {
  if (!selected) return { from, to };
  const wide = widenToCollages([...lines], from.line, to.line);
  return {
    from: wide.from < from.line || isQuoted(lines[from.line]) ? { line: wide.from, ch: 0 } : from,
    to: wide.to > to.line || isQuoted(lines[to.line]) ? { line: wide.to, ch: lines[wide.to].length } : to,
  };
}

export interface DraftInsertInput {
  /** The note's lines now. */
  lines: readonly string[];
  /** The editor's selection (or cursor) now. */
  from: Position;
  to: Position;
  /** Whether anything is selected now. */
  selected: boolean;
  /** The selected text when the dialog opened ("" when nothing was selected). */
  original: string;
  /** The finished block. */
  block: string;
  /** The images selected when the dialog opened, in order. */
  sources: readonly Placed[];
  /** The images in the finished block. */
  placed: readonly Placed[];
}

export interface DraftInsertPlan {
  /** The range to replace (equal for a plain insert). */
  from: Position;
  to: Position;
  /** The text to put there, padded with blank lines where it meets other text. */
  insert: string;
}

/**
 * How to write a new block into the note. The selected images that are in the block move into it, and
 * the block takes the place of the first of them; anything else in the selection stays. If the
 * selection is no longer what it was when the dialog opened (the note changed meanwhile), or none of its
 * images were used, nothing is taken out of the note: the block goes below the selection, or at the
 * cursor, moved where needed so it never cuts a collage, quote, table, code block, frontmatter or link
 * in two.
 */
export function planDraftInsert(o: DraftInsertInput): DraftInsertPlan {
  const { lines } = o;
  let { from, to } = draftSelectionRange(lines, o.from, o.to, o.selected);
  const unchanged = o.selected && rangeText(lines, from, to) === o.original;
  const used = unchanged ? usedSources(o.sources, o.placed) : new Set<number>();
  if (!used.size) {
    const at = o.selected ? { line: to.line, ch: lines[to.line].length } : from;
    from = to = safeInsertPosition([...lines], at);
  }
  const selection = rangeText(lines, from, to);
  const before = lines[from.line].slice(0, from.ch);
  const after = lines[to.line].slice(to.ch);
  // Past either end of the note these are undefined, as padBlock expects.
  const prev: string | undefined = lines[from.line - 1];
  const next: string | undefined = lines[to.line + 1];
  const text = selection ? placeCollage(selection, o.block, used) : o.block;
  return { from, to, insert: padBlock(text, before, after, prev, next) };
}
