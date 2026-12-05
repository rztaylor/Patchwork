// Floated pictures (pw:float): which pictures may float, how wide, and whether a column has room for
// text beside them. Pure; no DOM, no Obsidian imports.
import { BLOCK_BOUNDARY, fenceTracker, findEmbedSpans, type EmbedParams } from "./params.ts";

/** Smallest and largest width of a floated picture, in percent of the column. */
export const FLOAT_WIDTH_RANGE = [20, 60] as const;
/** Text width, in em, that must be left beside a floated picture; less and it is not floated. */
export const READABLE_LINE_EM = 16;
/** Gap between a floated picture and the text beside it, in em (styles.css uses the same). */
export const FLOAT_GAP_EM = 1;

/** The floated width in percent: the picture's own width (`pw:float=right,30`), else the plugin default, clamped. */
export function floatWidth(params: EmbedParams, defaultWidth: number): number {
  const [lo, hi] = FLOAT_WIDTH_RANGE;
  return Math.min(hi, Math.max(lo, params.floatWidth ?? defaultWidth));
}

/**
 * True when a picture `widthPercent` wide still leaves a readable line beside it in a column
 * `columnPx` wide, with text `emPx` high. One rule for phones, narrow panes and paper.
 */
export function floatFits(columnPx: number, widthPercent: number, emPx: number): boolean {
  if (!(columnPx > 0) || !(emPx > 0)) return false;
  const beside = columnPx * (1 - widthPercent / 100) - FLOAT_GAP_EM * emPx;
  return beside >= READABLE_LINE_EM * emPx;
}

export interface FloatLine {
  /** Zero-based line of the note. */
  line: number;
  /** Where the embed sits on that line (character offsets). */
  from: number;
  to: number;
  side: "left" | "right";
  /** Percent of the column. */
  width: number;
}

/** Lines that start a list item or a quote; lines after them in the same paragraph belong to them. */
const CONTAINER_START = /^\s{0,3}([-*+]\s|\d+[.)]\s|>)/;

/**
 * Every floated picture that may float: an image embed with `pw:float=left|right` on a top-level
 * paragraph line. Not in frontmatter, fenced or indented code, lists, quotes (so not in callouts
 * or collages), tables, or inside a link.
 */
export function findFloatLines(lines: string[], defaultWidth: number): FloatLine[] {
  const out: FloatLine[] = [];
  const fence = fenceTracker();
  let inFront = lines.length > 0 && lines[0].trim() === "---";
  let inContainer = false;
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i];
    if (inFront) {
      if (i > 0 && text.trim() === "---") inFront = false;
      continue;
    }
    if (fence.line(text) || fence.open) continue;
    if (text.trim() === "") { inContainer = false; continue; }
    if (BLOCK_BOUNDARY.test(text)) { inContainer = CONTAINER_START.test(text); continue; }
    // Indented lines are list content or code; unindented lines after a list item or quote are its lazy continuation.
    if (inContainer || /^\s/.test(text)) continue;
    for (const span of findEmbedSpans(text)) {
      const side = span.embed.params.float;
      if (!side) continue;
      if (text[span.from - 1] === "[" && text.startsWith("](", span.to)) continue;
      out.push({ line: i, from: span.from, to: span.to, side, width: floatWidth(span.embed.params, defaultWidth) });
    }
  }
  return out;
}
