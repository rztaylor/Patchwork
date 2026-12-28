// Pure: what "Insert collage" may take from the selected text, how to put the block back without
// losing anything else, and where a new block may go without cutting something in two. No DOM, no
// Obsidian imports.
import { frontmatterClose } from "./frontmatter.ts";
import { calloutTypeOf, collageTitle, hasEmbedMark, isCollageHeader, isEmptyCollage, isQuoted, mapHeader, parseCalloutType, quoteBlockAround, unquote } from "./header.ts";
import { NoteIndex } from "./noteIndex.ts";
import { fenceTracker, isCode, itemEnd, type LineKind, listItems } from "./noteStructure.ts";
import { findEmbedSpans, parseImageLine } from "./embed.ts";
import { cutEmbed } from "./noteLines.ts";

export interface SelectedEmbed {
  /** The embed exactly as written, so captions and settings survive. */
  text: string;
  target: string;
}

interface Line {
  raw: string;
  /** Image embeds on this line that a collage may take. */
  embeds: SelectedEmbed[];
  /** Header line of the collage this line belongs to, if any. */
  header: number | null;
}

/**
 * Only image-only lines count: plain ones, and those in a collage whose header is in the selection. Never
 * code, a plain quote or another callout, even when the selection starts below that block's first line.
 * `kinds` is what the selected lines are in their note: the selection alone cannot tell.
 */
function scan(selection: string, kinds: readonly LineKind[]): Line[] {
  // The note's kinds say which lines are fenced code, but not which are inside a quote.
  let fence = fenceTracker();
  let header: number | null = null;
  return selection.split("\n").map((raw, i) => {
    const code = isCode(kinds[i]);
    const quoted = isQuoted(raw) && !code;
    if (!quoted) { header = null; fence = fenceTracker(); }
    if (code) return { raw, embeds: [], header };
    const body = unquote(raw);
    if (fence.line(body)) return { raw, embeds: [], header };
    const callout = quoted ? calloutTypeOf(raw) : null;
    if (callout) header = parseCalloutType(callout) !== null ? i : null;
    const usable = !fence.open && (!quoted || header !== null) && parseImageLine(body, true) !== null;
    return { raw, header, embeds: usable ? findEmbedSpans(body).map((s) => ({ text: s.text, target: s.embed.target })) : [] };
  });
}

/** The images a new block may take from the selected text; `kinds` as `scan` takes them. */
export function selectedEmbeds(selection: string, kinds: readonly LineKind[]): SelectedEmbed[] {
  return scan(selection, kinds).flatMap((l) => l.embeds);
}

/**
 * The text to put in place of the selection. `used` holds indexes into selectedEmbeds() of the
 * images now in the block: only those leave their old place. The block goes where the first of
 * them was, or after the selection if none was used. `kinds` must be what selectedEmbeds() was given.
 * From under a list item, the block goes after the item: below the block, the rest of the item would no
 * longer belong to it, and deep enough in would turn into code.
 * A collage left with only its title gives it to the new block, if that is a collage; otherwise its header
 * stays, so no words go (PAT-271).
 */
export function placeCollage(selection: string, block: string, used: Set<number>, kinds: readonly LineKind[]): string {
  const lines = scan(selection, kinds);
  let n = 0;
  let at = -1;
  const kept: (string | null)[] = lines.map((line, i) => {
    const left = line.embeds.filter(() => !used.has(n++));
    if (left.length === line.embeds.length) return line.raw;
    if (at < 0) at = line.header ?? i;
    if (!left.length) return null;
    // From the last, so the others keep their number.
    return line.embeds.reduceRight((raw, embed, k) => (left.includes(embed) ? raw : cutEmbed(raw, k)), line.raw);
  });
  // A collage whose images all moved into the new block leaves no empty header behind.
  const titled: number[] = [];
  lines.forEach((line, i) => {
    if (line.header !== i) return;
    const mine = lines.flatMap((l, j) => (l.header === i ? [j] : []));
    if (!mine.some((j) => lines[j].embeds.length && kept[j] !== lines[j].raw)) return;
    const left = mine.flatMap((j) => kept[j] ?? []);
    if (isEmptyCollage(left)) for (const j of mine) kept[j] = null;
    else if (isEmptyCollage(left.slice(1))) titled.push(i);
  });
  // One title, and a new collage without one: it is that collage's title now.
  const title = titled.length === 1 ? collageTitle(lines[titled[0]].raw) : "";
  const header = block.split("\n")[0];
  if (title && !hasEmbedMark(title) && isCollageHeader(header) && !collageTitle(header)) {
    block = mapHeader(block, (h) => `${h.trimEnd()} ${title}`);
    lines.forEach((line, j) => { if (line.header === titled[0]) kept[j] = null; });
  }
  const join = (part: (string | null)[]) => part.filter((l): l is string => l !== null).join("\n").replace(/^\n+|\n+$/g, "");
  const split = at < 0 ? lines.length : kinds[at] === "under" ? itemEnd(lines.map((line) => line.raw), kinds, at) + 1 : at;
  return [join(kept.slice(0, split)), block, join(kept.slice(split))].filter(Boolean).join("\n\n");
}

/**
 * The lines to work on when the selection from line `from` to line `to` touches a collage: the whole
 * collage, so inserting never cuts one in two. Other selections are returned unchanged.
 */
export function widenToCollages(index: NoteIndex, from: number, to: number): { from: number; to: number } {
  const grow = (at: number): { start: number; end: number } => index.collageAt(at) ?? { start: at, end: at };
  return { from: grow(from).start, to: grow(to).end };
}

const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
/** A line with a pipe that may be a table row: not a code fence, whose label may hold a pipe too. */
const piped = (lines: readonly string[], kinds: readonly LineKind[], i: number) => (lines[i] ?? "").includes("|") && !isCode(kinds[i]);

/** Whether a table starts at line `i`: its header, with the delimiter row under it. `kinds` is what the note's lines are. */
export function isTableStart(lines: readonly string[], kinds: readonly LineKind[], i: number): boolean {
  return piped(lines, kinds, i) && piped(lines, kinds, i + 1) && TABLE_DELIMITER.test(lines[i + 1]);
}

export interface Position { line: number; ch: number }

/**
 * Where to put a new block asked for at `pos`. A position that would cut something in two (a list item with
 * all that is under it, a collage or other quote block, a table, an image link, a code block, the frontmatter)
 * moves to just after it, or before a code block that never closes. Any other position is returned unchanged.
 */
export function safeInsertPosition(index: NoteIndex, pos: Position): Position {
  const { lines } = index;
  const at = outsideBlocks(index, pos);
  const item = listItems(lines, index.writingKinds).find(({ start, end }) => start <= at.line && at.line <= end);
  if (!item) return at;
  // At the very start of the item the block goes above it, not into its indentation.
  if (at.line === item.start && !lines[at.line].slice(0, at.ch).trim()) return { line: at.line, ch: 0 };
  return { line: item.end, ch: lines[item.end].length };
}

/** `safeInsertPosition` but for lists: it may be inside a list item. */
function outsideBlocks(index: NoteIndex, pos: Position): Position {
  const { lines } = index;
  const endOf = (line: number): Position => ({ line, ch: lines[line].length });
  const { line, ch } = pos;

  // Properties as Reading view reads them: a first line of `---` that nothing closes is a divider there.
  const close = frontmatterClose(lines);
  if (close > 0 && line <= close) return endOf(close);

  const kinds = index.writingKinds;
  let open = -1;
  for (let i = 0; i < lines.length; i++) {
    if (kinds[i] === "fenceOpen" || kinds[i] === "itemFence") open = i;
    if (kinds[i] !== "fenceClose") continue;
    const inside = (line > open || (line === open && ch > 0)) && (line < i || (line === i && ch < lines[i].length));
    if (inside) return endOf(i);
    open = -1;
  }
  if (open >= 0 && (line > open || (line === open && ch > 0))) return { line: open, ch: 0 };

  // Below its own indentation, the block would be more of the indented code.
  if (kinds[line] === "code" && !lines[line].slice(0, ch).trim()) return { line, ch: 0 };

  // Cut in two, a line that starts with inline code of three backticks would open a fence above the block.
  if (!isCode(kinds[line]) && isCode(new NoteIndex([...lines.slice(0, line), lines[line].slice(0, ch)]).writingKinds[line])) return endOf(line);

  const quote = quoteBlockAround(lines, line);
  if (quote) return line === quote.start && ch === 0 ? pos : endOf(quote.end);

  // A table is a delimiter row under a header, then every following line with a pipe, up to a code fence.
  for (let i = 1; i < lines.length; i++) {
    const start = i - 1;
    if (!isTableStart(lines, kinds, start)) continue;
    let end = i;
    while (piped(lines, kinds, end + 1)) end++;
    if (line >= start && line <= end) return line === start && ch === 0 ? pos : endOf(end);
    i = end;
  }

  return findEmbedSpans(lines[line] ?? "").some((s) => ch > s.from && ch < s.to) ? endOf(line) : pos;
}
