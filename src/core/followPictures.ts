// Where the pictures of a block open in the editor dialog, or the one in the Picture dialog, are after the note
// changed from outside the dialog (a sync, another pane): what the dialog shows was drawn from the note as it was, and a change
// waiting in it must go to the same picture or to none. Also what stays selected after the dialog's own Undo.
// No DOM, no Obsidian imports.
import { type EmbedSpan, findEmbedSpans, targetFile } from "./embed.ts";

/** A block's place in a note's text. */
export interface TextRange { from: number; to: number }

/**
 * For each picture of the block at `was` in the note `before`, its index in the same block at `now` in
 * `after` (null if the block is gone), or null when it cannot be told for certain.
 *
 * A change from outside arrives as a difference between two texts, which does not say which of two like
 * pictures was added or removed, so the editor's own mapping of positions is not enough. A file the note
 * shows once before and after is the same picture wherever it went. Copies of one file keep their order
 * only if there are as many as before and everything from the first to the last of them is unchanged, its
 * settings too: the same files in the same order can still be a gallery turned round. The whole note is
 * counted, not just the block: a like block may have taken this one's place.
 */
export function followPictures(before: string, was: TextRange, after: string, now: TextRange | null): (number | null)[] {
  const old = findEmbedSpans(before), next = findEmbedSpans(after);
  const within = (r: TextRange) => (s: EmbedSpan) => s.from >= r.from && s.to <= r.to;
  const mine = old.filter(within(was));
  if (!now) return mine.map(() => null);
  const block = next.filter(within(now));
  return mine.map((picture) => {
    const from = copies(old, picture), to = copies(next, picture);
    if (from.length !== to.length) return null;
    if (from.length > 1 && textBetween(old, from) !== textBetween(next, to)) return null;
    const found = next[to[from.indexOf(old.indexOf(picture))]];
    if (targetFile(found.embed.target) !== targetFile(picture.embed.target)) return null;
    const at = block.indexOf(found);
    return at < 0 ? null : at;
  });
}

/**
 * Where the selected picture `i` is after the dialog's own Undo or Redo. Where followPictures cannot tell
 * (`sure` is null), it is still picture `i` if every other picture is where it was: then only this one's
 * settings or file changed, as when a Replace is undone. Good enough for what is selected, which the user
 * sees, and never for a change.
 */
export function selectedAfterUndo(i: number, sure: number | null, before: EmbedSpan[], after: EmbedSpan[]): number | null {
  if (sure !== null) return sure;
  const same = (s: EmbedSpan, j: number) => j === i || targetFile(s.embed.target) === targetFile(after[j].embed.target);
  return before.length === after.length && before.every(same) ? i : null;
}

/**
 * Where the one picture at `was` in the note `before` is in `after`, or null when it cannot be told for certain.
 * `undone`: the change was an Undo or Redo, after which it may also be the picture whose file alone changed
 * (selectedAfterUndo).
 */
export function followPicture(before: string, was: TextRange, after: string, undone: boolean): TextRange | null {
  const old = findEmbedSpans(before), next = findEmbedSpans(after);
  const i = old.findIndex((s) => s.from === was.from && s.to === was.to);
  if (i < 0) return null;
  const sure = followPictures(before, was, after, { from: 0, to: after.length })[0];
  const at = undone ? selectedAfterUndo(i, sure, old, next) : sure;
  return at === null ? null : { from: next[at].from, to: next[at].to };
}

/** A link's file name alone, in lower case: links that differ in the rest may lead to the same file. */
const fileName = (s: EmbedSpan): string => targetFile(s.embed.target).toLowerCase().replace(/^.*\//, "");

/** The places in `spans` of every picture that may show the same file as `picture`. */
function copies(spans: EmbedSpan[], picture: EmbedSpan): number[] {
  return spans.flatMap((s, i) => (fileName(s) === fileName(picture) ? [i] : []));
}

/** The pictures from the first to the last of `at`, as written. */
function textBetween(spans: EmbedSpan[], at: number[]): string {
  return spans.slice(at[0], at[at.length - 1] + 1).map((s) => s.text).join("\n");
}
