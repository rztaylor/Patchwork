// Pure: what "Insert collage" may take from the selected text, and how to put the block back
// without losing anything else. No DOM, no Obsidian imports.
import { frontmatterClose } from "./frontmatter.ts";
import { calloutTypeOf, isCollageHeader, parseCalloutType } from "./header.ts";
import { FENCE_LINE, fenceTracker, findEmbedSpans, parseImageLine } from "./params.ts";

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
 */
function scan(selection: string): Line[] {
  const fence = fenceTracker();
  let header: number | null = null;
  return selection.split("\n").map((raw, i) => {
    const quoted = /^\s*>/.test(raw);
    if (!quoted) header = null;
    const body = raw.replace(/^\s*>\s?/, "");
    if (fence.line(body)) return { raw, embeds: [], header };
    const callout = quoted ? calloutTypeOf(raw) : null;
    if (callout) header = parseCalloutType(callout) !== null ? i : null;
    const usable = !fence.open && (!quoted || header !== null) && parseImageLine(body, true) !== null;
    return { raw, header, embeds: usable ? findEmbedSpans(body).map((s) => ({ text: s.text, target: s.embed.target })) : [] };
  });
}

export function selectedEmbeds(selection: string): SelectedEmbed[] {
  return scan(selection).flatMap((l) => l.embeds);
}

/**
 * The text to put in place of the selection. `used` holds indexes into selectedEmbeds() of the
 * images now in the block: only those leave their old place. The block goes where the first of
 * them was, or after the selection if none was used.
 */
export function placeCollage(selection: string, block: string, used: Set<number>): string {
  const lines = scan(selection);
  let n = 0;
  let at = -1;
  const kept: (string | null)[] = lines.map((line, i) => {
    const left = line.embeds.filter(() => !used.has(n++));
    if (left.length === line.embeds.length) return line.raw;
    if (at < 0) at = line.header ?? i;
    if (!left.length) return null;
    const quote = /^\s*>\s?/.exec(line.raw)?.[0] ?? "";
    return quote + left.map((e) => e.text).join(" ");
  });
  // A collage whose images all moved into the new block leaves no empty header behind.
  lines.forEach((line, i) => {
    if (line.header !== i) return;
    const mine = (j: number) => lines[j].header === i;
    const taken = lines.some((l, j) => mine(j) && l.embeds.length && kept[j] !== l.raw);
    const rest = lines.some((_, j) => j !== i && mine(j) && kept[j] !== null && kept[j].replace(/^\s*>/, "").trim());
    if (taken && !rest) lines.forEach((_, j) => { if (mine(j)) kept[j] = null; });
  });
  const join = (part: (string | null)[]) => part.filter((l): l is string => l !== null).join("\n").replace(/^\n+|\n+$/g, "");
  const split = at < 0 ? lines.length : at;
  return [join(kept.slice(0, split)), block, join(kept.slice(split))].filter(Boolean).join("\n\n");
}

/**
 * The lines to work on when the selection from line `from` to line `to` touches a collage: the whole
 * collage, so inserting never cuts one in two. Other selections are returned unchanged.
 */
export function widenToCollages(lines: string[], from: number, to: number): { from: number; to: number } {
  const grow = (at: number): { start: number; end: number } => {
    if (!/^\s*>/.test(lines[at] ?? "")) return { start: at, end: at };
    let start = at;
    let end = at;
    while (start > 0 && /^\s*>/.test(lines[start - 1])) start--;
    while (end < lines.length - 1 && /^\s*>/.test(lines[end + 1])) end++;
    return isCollageHeader(lines[start]) ? { start, end } : { start: at, end: at };
  };
  return { from: grow(from).start, to: grow(to).end };
}

const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

export interface Position { line: number; ch: number }

/**
 * Where to put a new block asked for at `pos`. A position that would cut something in two (a collage
 * or other quote block, a table, an image link, a code block, the frontmatter) moves to just after it, or
 * before a code block that never closes. Any other position is returned unchanged.
 */
export function safeInsertPosition(lines: string[], pos: Position): Position {
  const endOf = (line: number): Position => ({ line, ch: lines[line].length });
  const { line, ch } = pos;

  const close = frontmatterClose(lines);
  if (close > 0 && line <= close) return endOf(close);
  const body = close + 1; // first line after the frontmatter

  const fence = fenceTracker();
  let open = -1;
  for (let i = body; i < lines.length; i++) {
    if (!fence.line(lines[i])) continue;
    if (fence.open) { open = i; continue; }
    const inside = (line > open || (line === open && ch > 0)) && (line < i || (line === i && ch < lines[i].length));
    if (inside) return endOf(i);
    open = -1;
  }
  if (fence.open && (line > open || (line === open && ch > 0))) return { line: open, ch: 0 };

  const quoted = (i: number) => /^\s*>/.test(lines[i] ?? "");
  if (quoted(line)) {
    let start = line;
    let end = line;
    while (start > 0 && quoted(start - 1)) start--;
    while (quoted(end + 1)) end++;
    return line === start && ch === 0 ? pos : endOf(end);
  }

  // A table is a delimiter row under a header, then every following line with a pipe, up to a code fence
  // (whose label may hold a pipe: it starts a code block, not another row).
  const piped = (i: number) => (lines[i] ?? "").includes("|") && !FENCE_LINE.test(lines[i]);
  for (let i = body + 1; i < lines.length; i++) {
    if (!piped(i) || !TABLE_DELIMITER.test(lines[i]) || !piped(i - 1)) continue;
    const start = i - 1;
    let end = i;
    while (piped(end + 1)) end++;
    if (line >= start && line <= end) return line === start && ch === 0 ? pos : endOf(end);
    i = end;
  }

  return findEmbedSpans(lines[line] ?? "").some((s) => ch > s.from && ch < s.to) ? endOf(line) : pos;
}
