// Where the pictures of a block open in the editor dialog are after the note changed from outside the
// dialog (a sync, another pane): what the dialog shows was drawn from the note as it was, and a change
// waiting in it must go to the same picture or to none. No DOM, no Obsidian imports.
import { type EmbedSpan, findEmbedSpans, targetFile } from "./params.ts";

/** A block's place in a note's text. */
export interface TextRange { from: number; to: number }

/**
 * For each picture of the block at `was` in the note `before`, its index in the same block at `now` in
 * `after` (null if the block is gone), or null when it cannot be told for certain.
 *
 * A change from outside arrives as a difference between two texts, which does not say which of two like
 * pictures was added or removed, so the editor's own mapping of positions is not enough. A file the note
 * shows once before and after is the same picture wherever it went. Copies of one file keep their order
 * only if there are as many as before and everything from the first to the last of them is unchanged. The
 * whole note is counted, not just the block: a like block may have taken this one's place.
 */
export function followPictures(before: string, was: TextRange, after: string, now: TextRange | null): (number | null)[] {
  const old = findEmbedSpans(before), next = findEmbedSpans(after);
  const within = (r: TextRange) => (s: EmbedSpan) => s.from >= r.from && s.to <= r.to;
  const mine = old.filter(within(was));
  if (!now) return mine.map(() => null);
  const block = next.filter(within(now));
  return mine.map((picture) => {
    const file = targetFile(picture.embed.target);
    const from = copies(old, file), to = copies(next, file);
    if (from.length !== to.length) return null;
    if (from.length > 1 && textBetween(old, from) !== textBetween(next, to)) return null;
    const at = block.indexOf(next[to[from.indexOf(old.indexOf(picture))]]);
    return at < 0 ? null : at;
  });
}

/** The places in `spans` of every picture of `file`. */
function copies(spans: EmbedSpan[], file: string): number[] {
  return spans.flatMap((s, i) => (targetFile(s.embed.target) === file ? [i] : []));
}

/** The pictures from the first to the last of `at`, as written. */
function textBetween(spans: EmbedSpan[], at: number[]): string {
  return spans.slice(at[0], at[at.length - 1] + 1).map((s) => s.text).join("\n");
}
