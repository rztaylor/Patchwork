// Pure: the smallest text change between two versions of a note. No DOM, no Obsidian imports.


/** The smallest replacement that turns `before` into `after`: one change for the editor, so one undo step. */
export function textChange(before: string, after: string): { from: number; to: number; insert: string } | null {
  if (before === after) return null;
  let start = 0;
  const max = Math.min(before.length, after.length);
  while (start < max && before[start] === after[start]) start++;
  let endB = before.length, endA = after.length;
  while (endB > start && endA > start && before[endB - 1] === after[endA - 1]) { endB--; endA--; }
  return { from: start, to: endB, insert: after.slice(start, endA) };
}
