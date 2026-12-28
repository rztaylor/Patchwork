// Where the text wrapping beside a floated picture ends, read from the note's lines. Reading view ends a
// wrap with CSS (`clear`); the editor cannot, because it would not know about the space that opens, so
// Live Preview puts a measured spacer at the line found here. Keep the two in step (styles.css, "Where the
// wrap ends"). Pure; no DOM, no Obsidian imports.
import { findEmbedSpans } from "./embed.ts";
import type { NoteIndex } from "./noteIndex.ts";
import { isCode, type LineKind } from "./noteStructure.ts";
import { isTableStart } from "./selection.ts";
import type { FloatablePicture } from "./float.ts";

/** One line of floated pictures, and the lines whose text wraps beside them. */
export interface FloatWrap {
  /** Zero-based line of the picture. */
  line: number;
  /** The first line after the wrap: it starts below the picture. The number of lines when the note ends first. */
  end: number;
  /** The picture's line holds nothing but floated pictures. */
  alone: boolean;
  /** Lines of lists beside the picture: each moves over as a whole, so its marker is not drawn over the picture. */
  lists: number[];
}

const UNDERLINE = /^\s{0,3}(=+|-+)\s*$/;
const MATHS = /^\s{0,3}\$\$/;
const EMBED = /!\[\[|!\[[^\]]*\]\(/;
/** HTML that is drawn as a block of its own; words styled with inline tags are not. */
const HTML_BLOCK = /^\s{0,3}<(!--|\/?(address|article|aside|audio|blockquote|body|center|details|dialog|div|dl|fieldset|figure|footer|form|h[1-6]|header|hr|iframe|main|nav|ol|p|pre|script|section|style|summary|table|ul|video)\b)/i;
const withoutCode = (text: string) => text.replace(/`[^`]*`/g, "");
/** Lines of a list, and those that go on with one. A quote's cannot be met: the quote has ended the wrap. */
const IN_LIST: readonly (LineKind | undefined)[] = ["item", "itemFence", "under", "nested", "lazy"];

/** Every line with a floated picture, and where its wrap ends. `pictures` are the note's (`findFloatablePictures`). */
export function findFloatWraps(index: NoteIndex, pictures: readonly FloatablePicture[]): FloatWrap[] {
  const floated = new Map<number, FloatablePicture[]>();
  for (const p of pictures) {
    if (!p.side) continue;
    const own = floated.get(p.line);
    if (own) own.push(p);
    else floated.set(p.line, [p]);
  }
  return Array.from(floated, ([line, own]) => ({ line, alone: isAlone(index.lines[line], own), ...wrapAfter(index, line) }));
}

function isAlone(text: string, floated: readonly FloatablePicture[]): boolean {
  let rest = "";
  let from = 0;
  for (const span of findEmbedSpans(text)) {
    if (!floated.some((p) => p.from === span.from)) continue;
    rest += text.slice(from, span.from);
    from = span.to;
  }
  return (rest + text.slice(from)).trim() === "";
}

function wrapAfter(index: NoteIndex, line: number): { end: number; lists: number[] } {
  const { lines, editorKinds: kinds } = index;
  const lists: number[] = [];
  /** First line of the paragraph being read. The picture's line starts one, but text can only end the wrap after it. */
  let paragraph: number | null = line;
  let inList = false;
  for (let i = line + 1; i < lines.length; i++) {
    const text = lines[i];
    const kind = kinds[i];
    if (kind === "blank") { paragraph = null; continue; }
    // What is in a list moves over with it, so nothing in one ends the wrap. Code is in it unless its fence
    // starts at the margin.
    inList = IN_LIST.includes(kind) || (inList && isCode(kind) && (kind !== "fenceOpen" || /^\s/.test(text)));
    if (inList) { lists.push(i); paragraph = null; continue; }
    if (paragraph !== null && UNDERLINE.test(text)) return { end: Math.max(paragraph, line + 1), lists };
    // A row of pipes is a table only with a delimiter row under its first.
    const rule = kind === "break" && !text.trimStart().startsWith("|");
    if (rule || kind === "heading" || kind === "quote" || isCode(kind) || MATHS.test(text) || HTML_BLOCK.test(text)
      || EMBED.test(withoutCode(text)) || isTableStart(lines, kinds, i)) return { end: i, lists };
    paragraph ??= i;
  }
  return { end: lines.length, lists };
}
