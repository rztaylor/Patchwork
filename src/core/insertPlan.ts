// The pictures the editor dialog opens with from a selection (`draftSelection`), where a new gallery or collage
// goes when the dialog inserts it, and what text replaces what.
// The dialog reads the note and the selection, asks planDraftInsert, and applies the answer as one
// editor change. Pure: no DOM, no Obsidian.
import { padBlock } from "./collage.ts";
import { usedSources, type Placed } from "./draft.ts";
import { placeCollage, safeInsertPosition, selectedEmbeds, type SelectedEmbed, widenToCollages, type Position } from "./selection.ts";
import { isQuoted } from "./header.ts";
import { type Note, readNote } from "./noteIndex.ts";
import { itemEnd } from "./noteStructure.ts";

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
export function draftSelectionRange(note: Note, from: Position, to: Position, selected: boolean): { from: Position; to: Position } {
  if (!selected) return { from, to };
  const index = readNote(note);
  const { lines } = index;
  const wide = widenToCollages(index, from.line, to.line);
  return {
    from: wide.from < from.line || isQuoted(lines[from.line]) ? { line: wide.from, ch: 0 } : from,
    to: wide.to > to.line || isQuoted(lines[to.line]) ? { line: wide.to, ch: lines[wide.to].length } : to,
  };
}

/**
 * Whether `line`, left first (or last) of the selection's `rows` counted from that end, had no blank line
 * between it and the line next to the selection. Then none is added: it would part a paragraph or a list
 * item, or go inside code.
 */
function meetsEdge(rows: readonly string[], line: string): boolean {
  const at = rows.indexOf(line);
  return at >= 0 && rows.slice(0, at + 1).every((row) => row !== "");
}

/** The text of a range `draftSelectionRange` gave, and the images in it a new block may take, as the whole note reads them. */
export function draftSelection(note: Note, from: Position, to: Position): { text: string; embeds: SelectedEmbed[] } {
  const index = readNote(note);
  const text = rangeText(index.lines, from, to);
  return { text, embeds: selectedEmbeds(text, index.writingKinds.slice(from.line, to.line + 1)) };
}

export interface DraftInsertInput {
  /** The note now. */
  lines: Note;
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
 * selection or the images in it are no longer what they were when the dialog opened (the note changed
 * meanwhile, perhaps turning the selection into code), or none of its
 * images were used, nothing is taken out of the note: the block goes below the selection, or at the
 * cursor, moved where needed so it never cuts a collage, quote, table, code block, frontmatter or link
 * in two.
 */
export function planDraftInsert(o: DraftInsertInput): DraftInsertPlan {
  const index = readNote(o.lines);
  const { lines, writingKinds: kinds } = index;
  let { from, to } = draftSelectionRange(index, o.from, o.to, o.selected);
  const now = draftSelection(index, from, to);
  const unchanged = o.selected && now.text === o.original
    && now.embeds.length === o.sources.length && now.embeds.every((e, i) => e.text === o.sources[i].text);
  const used = unchanged ? usedSources(o.sources, o.placed) : new Set<number>();
  if (!used.size) {
    const at = o.selected ? { line: to.line, ch: lines[to.line].length } : from;
    from = to = safeInsertPosition(index, at);
  }
  const under = kinds.slice(from.line, to.line + 1).lastIndexOf("under");
  if (used.size && under >= 0) {
    // Images under a list item: take in the rest of the item, for the block to go after it.
    const line = Math.max(to.line, itemEnd(lines, kinds, from.line + under));
    const wide = { line, ch: lines[line].length };
    const embeds = draftSelection(index, from, wide).embeds;
    // Not where the rest of a line cut by the selection keeps its images from being taken.
    if (o.sources.every((source, i) => source.text === embeds[i]?.text)) to = wide;
    if (!lines[from.line].slice(0, from.ch).trim()) from = { line: from.line, ch: 0 };
  }
  const selection = rangeText(lines, from, to);
  const before = lines[from.line].slice(0, from.ch);
  const after = lines[to.line].slice(to.ch);
  // Past either end of the note these are undefined, as padBlock expects.
  const prev: string | undefined = lines[from.line - 1];
  const next: string | undefined = lines[to.line + 1];
  const text = selection ? placeCollage(selection, o.block, used, kinds.slice(from.line, to.line + 1)) : o.block;
  const rows = selection.split("\n");
  const left = text.split("\n");
  const first = left[0], last = left[left.length - 1];
  const lead = !text.startsWith(o.block) && meetsEdge(rows, first);
  const trail = !text.endsWith(o.block) && meetsEdge([...rows].reverse(), last);
  return { from, to, insert: padBlock(
    text,
    // A line the selection cut in two, whose selected part stays, is still one line.
    lead && first === rows[0] ? "" : before, trail && last === rows[rows.length - 1] ? "" : after,
    lead ? undefined : prev, trail ? undefined : next,
  ) };
}
