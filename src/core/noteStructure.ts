// Pure: what kind of line each line of a note is (properties, code, a list or quote, a heading, plain
// text). The one reading of a note's structure: every feature that needs to know asks here, so two of
// them cannot disagree about a line. No DOM, no Obsidian imports.
import { editorBodyStart } from "./frontmatter.ts";
import { isQuoted } from "./header.ts";

/**
 * What a line of the note is:
 * - `properties`: the frontmatter.
 * - `fence`: a line that opens or closes fenced code. `code`: a line inside fenced code, or indented code
 *   (four columns or more, outside a list, where no paragraph is there for it to continue).
 * - `blank`: an empty line, or one of only spaces, outside fenced code.
 * - `container`: a line that starts a list item, or is quoted, and a heading, rule or table row in an item.
 * - `under`: a line indented under a list item, so part of it: straight after its text by any amount,
 *   otherwise (after a blank line, say) at least as far as that text.
 * - `lazy`: a line that continues the paragraph of a list item or quote without being indented under the
 *   item or quoted. Markdown reads it as part of them; Live Preview draws it as a line of its own.
 * - `heading`. `break`: a rule or a table row, which end a paragraph as a heading does.
 * - `text`: a line of a top-level paragraph.
 */
export type LineKind = "properties" | "fence" | "code" | "blank" | "container" | "under" | "lazy" | "heading" | "break" | "text";

/** A line that opens or closes a fenced code block (three or more backticks or tildes). */
const FENCE_LINE = /^\s*(`{3,}|~{3,})(.*)$/;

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

/** A list item: its marker, then the space before its text. */
const LIST_ITEM = /^(\s*(?:[-*+]|\d+[.)]))\s/;

/**
 * How far in the text of a list item starts: lines at least that far in belong to it, also after a blank
 * line. Text five columns or more from its marker is code in the item, whose own text starts at one.
 */
function itemIndent(text: string, marker: string): number {
  const at = indentOf(text.replace(marker, " ".repeat(marker.length)));
  return at > marker.length + 4 ? marker.length + 1 : at;
}

const HEADING = /^\s*#{1,6}(\s|$)/;
/** A rule (`---`, `***`, `___`) or a table row. */
const RULE_OR_ROW = /^\s*((-{3,}|\*{3,}|_{3,})\s*$|\|)/;
/** Indented by at most three characters: deeper, a line continues the paragraph above it or is code. */
const SHALLOW = /^\s{0,3}\S/;

/**
 * The kind of every line of the note, in one pass. `body` is the note's first line after its properties,
 * as the editor reads them unless given.
 */
export function lineKinds(lines: readonly string[], body = editorBodyStart(lines)): LineKind[] {
  const out: LineKind[] = [];
  const fence = fenceTracker();
  /** How far in a line must be to belong to the list being read after a blank line; 0 outside a list. */
  let listIndent = 0;
  /** A paragraph is being read, so an indented line continues it and is not code. */
  let inParagraph = false;
  /** That paragraph belongs to a list item or quote, so an unindented line continues it too. */
  let held = false;
  lines.forEach((text, i) => {
    if (i < body) { out.push("properties"); return; }
    if (fence.open) { out.push(fence.line(text) ? "fence" : "code"); return; }
    if (text.trim() === "") { out.push("blank"); inParagraph = held = false; return; }
    const indent = indentOf(text);
    const shallow = SHALLOW.test(text);
    const item = shallow ? LIST_ITEM.exec(text) : null;
    const ends = !shallow ? null : HEADING.test(text) ? "heading" : RULE_OR_ROW.test(text) ? "break" : null;
    // Only plain text continues an item's paragraph without reaching the item's own text.
    const continues = held && indent > 0 && !item && !ends && !FENCE_LINE.test(text);
    const under = listIndent > 0 && (indent >= listIndent || continues);
    if (!under && !inParagraph && indent >= 4) { out.push("code"); listIndent = 0; held = false; return; }
    if (fence.line(text)) { out.push("fence"); if (!under) listIndent = 0; inParagraph = held = false; return; }
    const quoted = shallow && isQuoted(text);
    if (under || item) {
      if (item && !under) listIndent = itemIndent(text, item[1]);
      out.push(item || ends || quoted ? "container" : "under");
      inParagraph = held = true;
      return;
    }
    if (!held || ends) listIndent = 0;
    if (ends) { out.push(ends); inParagraph = held = false; return; }
    // Obsidian reads a line indented as code below a quote line as code, not as more of the quote.
    if (quoted) { out.push("container"); inParagraph = false; held = true; return; }
    out.push(held ? "lazy" : "text");
    inParagraph = !held;
  });
  return out;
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
  return kind === "properties" || kind === "fence" || kind === "code";
}

/** Which lines are code or properties. Patchwork never treats such lines as one of its blocks (PAT-158). */
export function codeLines(lines: readonly string[]): boolean[] {
  return lineKinds(lines).map(isCode);
}

/** The last line of the list item that line `at`, one of kind `under`, belongs to. */
export function itemEnd(lines: readonly string[], kinds: readonly LineKind[], at: number): number {
  let end = at;
  for (let i = at + 1; i < lines.length; i++) {
    const kind = kinds[i];
    if (kind === "blank") continue;
    const indented = /^\s/.test(lines[i]) && (kind === "container" || kind === "fence");
    if (kind !== "under" && kind !== "lazy" && kind !== "code" && !indented) break;
    end = i;
  }
  return end;
}
