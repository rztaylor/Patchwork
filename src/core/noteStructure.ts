// Pure: what kind of line each line of a note is (properties, code, a list or quote, a heading, plain
// text). The one reading of a note's structure: every feature that needs to know asks it, through the note's
// index (`noteIndex.ts`), so two of them cannot disagree about a line. Not here: what an embed, a collage or
// a gallery is. No DOM, no Obsidian imports.
import { editorBodyStart, frontmatterClose } from "./frontmatter.ts";
import { isQuoted } from "./header.ts";

/**
 * What a line of the note is:
 * - `properties`: the frontmatter.
 * - `fenceOpen`, `fenceClose`: the lines around fenced code. `code`: a line inside fenced code, or indented
 *   code (four columns or more into what it is in, where no paragraph is there for it to continue).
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

/** Text that opens a code fence: three or more backticks or tildes, then a label with no backtick (inline code has one). */
const FENCE = /^(`{3,}|~{3,})[^`]*$/;

/** Whether the text closes a fence opened with `mark`: the same character, at least as many, and nothing else. */
function closes(mark: string, text: string): boolean {
  return text.length >= mark.length && text === mark[0].repeat(text.length);
}

/**
 * Follow fenced code line by line. A fence is closed only by the same character, at least as long,
 * with nothing after it, so shorter fences inside it are just code. Returns true for fence lines.
 * For a whole note ask `lineKinds`; this is for a piece of one, such as a selection.
 */
export function fenceTracker(): { line(text: string): boolean; readonly open: boolean } {
  let mark: string | undefined;
  return {
    get open() { return mark !== undefined; },
    line(line) {
      const text = line.trim();
      if (mark === undefined) { mark = FENCE.exec(text)?.[1]; return mark !== undefined; }
      if (!closes(mark, text)) return false;
      mark = undefined;
      return true;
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

const HEADING = /^#{1,6}(\s|$)/;
/** A rule (three or more of `-`, `*` or `_`, with or without spaces between) or a table row. */
const RULE_OR_ROW = /^(([-*_])\s*(\2\s*){2,}$|\|)/;
/** A list marker, with the spaces after it and a task's box. A tab stays with the text: no fence opens after one. */
const MARKER = /^([-*+]|\d+[.)])(?=\s)( +(\[.\]\s)?)?/;

/**
 * A line without what it is in and its own first list marker and task box: `text` is what is left. `items` and
 * `within` say how far in the text of each list item starts, outermost first: those open above the line, and
 * those it is in; `item` the same for the item it starts itself. `deep`: four columns or more into what it is
 * in, so code or more of the paragraph above, and never a start of anything.
 */
function peel(line: string, items: readonly number[]): { indent: number; within: number[]; deep: boolean; item: number | null; text: string } {
  const indent = indentOf(line);
  const within = items.filter((start) => start <= indent);
  const deep = indent - (within[within.length - 1] ?? 0) >= 4;
  const text = line.trim();
  const marker = deep || RULE_OR_ROW.test(text) ? null : MARKER.exec(line.trimStart());
  if (!marker) return { indent, within, deep, item: null, text };
  const end = indent + marker[1].length;
  const start = indentOf(" ".repeat(end) + line.trimStart().slice(marker[1].length));
  // Text five columns or more from its marker is code in the item, whose own text then starts at one.
  return { indent, within, deep, item: start > end + 4 ? end + 1 : start, text: line.trimStart().slice(marker[0].length).trimEnd() };
}

/** After such a line (or at the start) a line four columns in is code; after any other it goes on with the paragraph. */
const CODE_MAY_FOLLOW: readonly (LineKind | undefined)[] = [undefined, "properties", "blank", "heading", "fenceClose", "code"];

/**
 * The kind of every line of the note, in one pass. `body` is the note's first line after its properties,
 * as the editor reads them unless given.
 *
 * What is code is what Live Preview marks as code, also where Reading view reads the note another way:
 * - A fence runs on until a line closes it, whatever ends before that. Only a line indented as the opening one
 *   does; for a fence on a list marker's own line, any from the marker's indentation to four columns a list level.
 * - A line has one list marker at most, so `` - - ``` `` opens nothing.
 * - An unindented line, or a quote outside the item, ends a list.
 */
export function lineKinds(lines: readonly string[], body = editorBodyStart(lines)): LineKind[] {
  const out: LineKind[] = [];
  /** The open fence, and the indentation, from and to, of a line that may close it. */
  let fence: { mark: string; from: number; to: number } | null = null;
  let items: number[] = [];
  /** The paragraph a plain line would go on with, if it is a list item's or a quote's. */
  let held: "item" | "quote" | null = null;
  lines.forEach((line, i) => {
    if (i < body) { out.push("properties"); return; }
    if (fence) {
      const indent = indentOf(line);
      const closed = indent >= fence.from && indent <= fence.to && closes(fence.mark, line.trim());
      if (closed) fence = null;
      out.push(closed ? "fenceClose" : "code");
      return;
    }
    // An unindented line that goes on with an item ends the list, but for another item straight after it.
    const over = out[i - 1] === "lazy" && !MARKER.test(line.trim());
    if (line.trim() === "") { out.push("blank"); held = null; if (over) items = []; return; }
    const { indent, within, deep, item, text } = peel(line, over ? [] : items);
    const quoted = isQuoted(line) && (!deep || held !== null);
    if (deep && !quoted && CODE_MAY_FOLLOW.includes(out[i - 1])) { out.push("code"); items = within; return; }
    const mark = deep ? undefined : FENCE.exec(text)?.[1];
    const ends = deep || item !== null ? null : HEADING.test(text) ? "heading" : RULE_OR_ROW.test(text) ? "break" : null;
    const starts = item !== null || mark !== undefined || ends !== null || quoted;
    // Straight after an item's text, plain text belongs to it at any indentation.
    const under = within.length > 0 || (held === "item" && indent > 0 && !starts);
    const inside = item === null ? within : [...within, item];
    if (mark) {
      fence = { mark, from: indent, to: item === null ? indent : 4 * inside.length };
      out.push(item !== null && !under ? "itemFence" : "fenceOpen");
      held = null;
    } else if (under || item !== null) {
      out.push(!under ? "item" : starts ? "nested" : "under");
      held = "item";
    } else if (ends) {
      out.push(ends);
      held = null;
    } else {
      out.push(quoted ? "quote" : held ? "lazy" : "text");
      if (quoted || held) held = "quote";
    }
    if (out[i] !== "lazy") items = inside;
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

/** Whether a line of this kind is code or properties, not the note's own text: never one of Patchwork's blocks (PAT-158). */
export function isCode(kind: LineKind | undefined): boolean {
  return kind === "properties" || kind === "itemFence" || kind === "fenceOpen" || kind === "code" || kind === "fenceClose";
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
    } else if (kind !== "under" && kind !== "nested" && kind !== "lazy" && kind !== "code") break;
    end = i;
  }
  return end;
}

/**
 * The outermost list items of the note, each with everything that belongs to it: its first and last line. A
 * block of its own cannot go inside one: what comes after it would leave the item, and deep enough in turn into
 * code (PAT-270). An item ends before code under it that never closes; code it starts with itself is all its own.
 */
export function listItems(lines: readonly string[], kinds: readonly LineKind[]): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (kinds[i] !== "item" && kinds[i] !== "itemFence") continue;
    const start = i;
    if (kinds[i] === "itemFence") {
      let close = i + 1;
      while (kinds[close] === "code") close++;
      if (kinds[close] === "fenceClose") i = close;
    }
    i = itemEnd(lines, kinds, i);
    out.push({ start, end: i });
  }
  return out;
}
