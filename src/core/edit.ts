// Pure helpers that rewrite a block's pictures for the editor dialog: swap, move, remove, replace and
// add image embeds. Every action is a rewrite of the source, so these are what the UI calls; the UI
// only decides which text range to replace. No DOM, no Obsidian imports.
import { isQuoted, onlyQuoteMarkers } from "./header.ts";
import { findEmbedSpans } from "./embed.ts";

/** Swap the text of the a-th and b-th image embeds in a block of text. */
export function swapEmbeds(text: string, a: number, b: number): string {
  if (a === b) return text;
  const spans = findEmbedSpans(text);
  if (a < 0 || b < 0 || a >= spans.length || b >= spans.length) return text;
  const [lo, hi] = a < b ? [spans[a], spans[b]] : [spans[b], spans[a]];
  return text.slice(0, lo.from) + hi.text + text.slice(lo.to, hi.from) + lo.text + text.slice(hi.to);
}

/** Move the image embed at index `from` so it ends up at index `to` (the others shift along). */
export function moveEmbed(text: string, from: number, to: number): string {
  if (from === to) return text;
  const spans = findEmbedSpans(text);
  if (from < 0 || to < 0 || from >= spans.length || to >= spans.length) return text;
  // Re-slot the embed texts into the same positions in the new order.
  const order = spans.map((_, i) => i);
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  let out = "";
  let at = 0;
  spans.forEach((span, slot) => {
    out += text.slice(at, span.from) + spans[order[slot]].text;
    at = span.to;
  });
  return out + text.slice(at);
}

/**
 * Remove the i-th image embed. If that leaves its line with nothing but a quote marker, the whole
 * line goes too, so no empty `>` line is left behind.
 */
export function removeEmbed(text: string, i: number): string {
  const spans = findEmbedSpans(text);
  if (i < 0 || i >= spans.length) return text;
  const { from, to } = spans[i];
  const removed = text.slice(0, from) + text.slice(to);
  // lastIndexOf from -1 would still look at index 0, so the first line is handled on its own.
  const lineStart = from > 0 ? removed.lastIndexOf("\n", from - 1) + 1 : 0;
  const nl = removed.indexOf("\n", from);
  const lineEnd = nl === -1 ? removed.length : nl;
  const line = removed.slice(lineStart, lineEnd);
  if (onlyQuoteMarkers(line)) {
    // Drop the line and one adjoining newline.
    return lineStart > 0
      ? removed.slice(0, lineStart - 1) + removed.slice(lineEnd)
      : removed.slice(lineEnd + (nl === -1 ? 0 : 1));
  }
  return removed;
}

/**
 * Replace the i-th image embed with a new one. The old embed's parameters are dropped on purpose:
 * a focus point or caption belongs to the old picture, not the new one.
 */
export function replaceEmbed(text: string, i: number, newEmbed: string): string {
  const spans = findEmbedSpans(text);
  if (i < 0 || i >= spans.length) return text;
  return text.slice(0, spans[i].from) + newEmbed + text.slice(spans[i].to);
}

/** Add an image as a new last line, quoted if the block is a callout, as every line Patchwork writes in one is. */
export function appendEmbed(text: string, newEmbed: string): string {
  if (!text) return newEmbed; // an empty gallery draft
  const lastLine = text.slice(text.lastIndexOf("\n") + 1);
  const prefix = isQuoted(lastLine) ? "> " : "";
  return `${text}\n${prefix}${newEmbed}`;
}

/**
 * Add an image at gap `at` (0 is before the first image, the image count or more is the end). An image
 * that starts its line gets the new one on a line of its own above it, with the same quote marker; one
 * that shares a line with the image before it gets the new one just before it on that line.
 */
export function insertEmbed(text: string, at: number, newEmbed: string): string {
  const spans = findEmbedSpans(text);
  if (at >= spans.length) return appendEmbed(text, newEmbed);
  const { from } = spans[Math.max(0, at)];
  const lead = text.slice(text.lastIndexOf("\n", from - 1) + 1, from);
  const sep = onlyQuoteMarkers(lead) ? `\n${lead}` : " ";
  return text.slice(0, from) + newEmbed + sep + text.slice(from);
}

/**
 * Where image `from` ends up (its new index, for moveEmbed) when it is dropped in gap `gap` of `count`
 * images (gap g sits before image g; gap count is the end). Null when the drop would not move it: the
 * gaps on either side of the image itself, or a gap out of range.
 */
export function moveToGap(from: number, gap: number, count: number): number | null {
  if (from < 0 || from >= count || gap < 0 || gap > count) return null;
  const to = gap > from ? gap - 1 : gap;
  return to === from ? null : to;
}
