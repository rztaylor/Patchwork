// Pure: what kind of line each line of a note is (properties, code, a list or quote, a heading, plain
// text). The one reading of a note's structure: every feature that needs to know asks here, so two of
// them cannot disagree about a line. No DOM, no Obsidian imports.
import { editorBodyStart, frontmatterClose } from "./frontmatter.ts";
import { isQuoted } from "./header.ts";

/**
 * What a line of the note is:
 * - `properties`: the frontmatter.
 * - `fenceOpen`, `fenceClose`: the lines around fenced code. `code`: a line inside fenced code, or indented
 *   code (four columns or more, outside a list, where no paragraph is there for it to continue).
 * - `blank`: an empty line, or one of only spaces, outside fenced code.
 * - `item`: a line that starts a list item outside any other. `itemFence`: such a line whose text opens
 *   fenced code (`` - ``` ``).
 * - `under`: a line indented under a list item, so part of it: straight after its text by any amount,
 *   otherwise (after a blank line, say) at least as far as that text. `nested`: such a line that starts
 *   something of its own there: an item, quote, heading, rule or table row.
 * - `quote`: a quoted line outside a list.
 * - `lazy`: a line that continues the paragraph of a list item or quote without being indented under the
 *   item or quoted. Markdown reads it as part of them; Live Preview draws it as a line of its own.
 * - `heading`. `break`: a rule or a table row, which end a paragraph as a heading does.
 * - `text`: a line of a top-level paragraph.
 */
export type LineKind = "properties" | "fenceOpen" | "fenceClose" | "code" | "blank" | "item" | "itemFence" | "under" | "nested" | "quote"
  | "lazy" | "heading" | "break" | "text";

/** A line that opens or closes a fenced code block: three or more backticks or tildes, with no backtick after backticks (inline code). */
const FENCE_LINE = /^\s*(`{3,}(?!.*`)|~{3,})(.*)$/;

/**
 * Follow fenced code line by line. A fence is closed only by the same character, at least as long,
 * with nothing after it, so shorter fences inside it are just code. Returns true for fence lines.
 * For a whole note ask `lineKinds`; this is for a piece of one, such as a selection.
 */
export function fenceTracker(): { line(text: string): boolean; readonly open: boolean } {
  let fence: string | null = null;
  return {
    get open() { return fence !== null; },
    line(text) {
      const m = FENCE_LINE.exec(text);
      if (!m) return false;
      if (fence === null) { fence = m[1]; return true; }
      if (m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim()) { fence = null; return true; }
      return false;
    },
  };
}

/** A line's indentation in columns, a tab reaching the next multiple of four. */
function indentOf(text: string): number {
  let col = 0;
  for (const ch of text) {
    if (ch === " ") col++;
    else if (ch === "\t") col += 4 - (col % 4);
    else break;
  }
  return col;
}

/** A list item: its marker, then the space before its text, or nothing. */
const LIST_ITEM = /^(\s*(?:[-*+]|\d+[.)]))(\s|$)/;

/**
 * How far in the text of each list item a line starts begins (`- - a` starts two), and that text, its markers
 * made spaces. Lines at least that far in belong to the item, also after a blank line. Text five columns or
 * more from its marker is code in the item, whose own text then starts at one.
 */
function itemStarts(line: string): { starts: number[]; text: string } {
  const starts: number[] = [];
  let text = line;
  for (let item = LIST_ITEM.exec(text); item && !RULE_OR_ROW.test(text); item = LIST_ITEM.exec(text)) {
    const end = indentOf(text) + item[1].trim().length;
    text = " ".repeat(end) + text.slice(item[1].length);
    const at = indentOf(text);
    const deep = at > end + 4 || !text.trim();
    starts.push(deep ? end + 1 : at);
    if (deep) break;
  }
  return { starts, text };
}

const HEADING = /^\s*#{1,6}(\s|$)/;
/** A rule (three or more of `-`, `*` or `_`, with or without spaces between) or a table row. */
const RULE_OR_ROW = /^\s*(([-*_])\s*(\2\s*){2,}$|\|)/;

/**
 * The kind of every line of the note, in one pass. `body` is the note's first line after its properties,
 * as the editor reads them unless given.
 */
export function lineKinds(lines: readonly string[], body = editorBodyStart(lines)): LineKind[] {
  const out: LineKind[] = [];
  let fence = fenceTracker();
  /** How far in the text of the item the open fence is in starts; 0 for a fence outside a list. */
  let fenceIn = 0;
  /** How far in the text of each list item being read starts, outermost first; empty outside a list. */
  let items: number[] = [];
  /** A paragraph is being read, so an indented line continues it and is not code. */
  let inParagraph = false;
  /** The last line is quoted, or goes on with a quoted one, so a quoted line goes on with it at any indentation. */
  let inQuote = false;
  /** That paragraph belongs to a list item or quote, so an unindented line continues it too. */
  let held = false;
  lines.forEach((text, i) => {
    if (i < body) { out.push("properties"); return; }
    const indent = indentOf(text);
    if (fence.open) {
      if (indent - fenceIn >= 4 || !fence.line(text)) { out.push("code"); return; }
      if (indent >= fenceIn) { out.push("fenceClose"); return; }
      // An item's fence ends with the item: a line outside it that looks like its end opens another.
      fence = fenceTracker();
    }
    if (text.trim() === "") { out.push("blank"); inParagraph = held = inQuote = false; return; }
    const within = items.filter((start) => start <= indent);
    // Deeper in what it belongs to, a line continues the paragraph above it or is code.
    const shallow = indent - (within[within.length - 1] ?? 0) < 4;
    const ends = !shallow ? null : HEADING.test(text) ? "heading" : RULE_OR_ROW.test(text) ? "break" : null;
    // A marker with no text does not end a paragraph.
    const item = shallow && !ends && !(inParagraph && !held && LIST_ITEM.exec(text)?.[2] === "") && LIST_ITEM.test(text) ? itemStarts(text) : null;
    const starts = item ? [...within, ...item.starts] : within;
    const own = starts[starts.length - 1] ?? 0;
    const opening = item?.text ?? text;
    const fenced = shallow && indentOf(opening) - own < 4 && FENCE_LINE.test(opening);
    const quoted = isQuoted(text) && (shallow || inQuote);
    // Only plain text continues an item's paragraph without reaching the item's own text.
    const continues = held && items.length > 0 && indent > 0 && !item && !ends && !fenced && !quoted;
    const under = within.length > 0 || continues;
    if (!continues) {
      if (under) items = within;
      else if (!held || ends || item || fenced || quoted) items = [];
    }
    if (item) items.push(...item.starts);
    inQuote = quoted || (inQuote && !item && !ends && !fenced);
    if (!under && !quoted && !inParagraph && indent >= 4) { out.push("code"); items = []; held = inQuote = false; return; }
    if (fenced) {
      fence.line(opening);
      fenceIn = own;
      out.push(item && !under ? "itemFence" : "fenceOpen");
      inParagraph = held = false;
      return;
    }
    if (under || item) {
      out.push(!under ? "item" : item || ends || quoted ? "nested" : "under");
      inParagraph = held = true;
      return;
    }
    if (ends) { out.push(ends); inParagraph = held = false; return; }
    // Obsidian reads a line indented as code below a quote line as code, not as more of the quote.
    if (quoted) { out.push("quote"); inParagraph = false; held = true; return; }
    out.push(held ? "lazy" : "text");
    inParagraph = !held;
  });
  return out;
}

/**
 * `lineKinds` with the properties as Reading view reads them: a first line of `---` that nothing closes is a
 * divider there. For writing to a note, which must be right in both views.
 */
export function writingKinds(lines: readonly string[]): LineKind[] {
  return lineKinds(lines, frontmatterClose(lines) + 1);
}

/**
 * Whether a line of this kind is a line of a paragraph as Live Preview draws it: the only lines whose
 * pictures form a gallery or can be moved.
 */
export function isParagraphLine(kind: LineKind | undefined): boolean {
  return kind === "text" || kind === "lazy";
}

/** Whether a line of this kind is code or properties, not the note's own text. */
export function isCode(kind: LineKind | undefined): boolean {
  return kind === "properties" || kind === "itemFence" || kind === "fenceOpen" || kind === "code" || kind === "fenceClose";
}

/** Which lines are code or properties. Patchwork never treats such lines as one of its blocks (PAT-158). */
export function codeLines(lines: readonly string[]): boolean[] {
  return lineKinds(lines).map(isCode);
}

/**
 * The last line of the outermost list item that line `at`, one of kind `under`, belongs to; before a code
 * fence the item does not close, as everything below that is code.
 */
export function itemEnd(lines: readonly string[], kinds: readonly LineKind[], at: number): number {
  let end = at;
  for (let i = at + 1; i < lines.length; i++) {
    const kind = kinds[i];
    if (kind === "blank") continue;
    if (kind === "fenceOpen" && /^\s/.test(lines[i])) {
      do i++; while (kinds[i] === "code");
      if (kinds[i] !== "fenceClose") break;
    } else if (kind !== "under" && kind !== "nested" && kind !== "lazy") break;
    end = i;
  }
  return end;
}
