// Pure: the smallest text change between two versions of a note, and telling Patchwork's own changes from
// typing. No DOM, no Obsidian imports.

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

/** The editor's name (CodeMirror user event) for a change Patchwork makes at the user's request, from a dialog, popover or menu. */
export const OWN_EDIT = "input.patchwork";

/** The editor's name for a change made by dropping a dragged picture, in the note or into a collage: the one CodeMirror gives its own drags. */
export const PICTURE_DROP = "move.drop";

/** Whether a change with this user event is the user typing, pasting or deleting in the note, not an edit of Patchwork's own. */
export function isTyping(userEvent: string | undefined): boolean {
  return userEvent !== undefined && userEvent !== OWN_EDIT && /^(input|delete)(\.|$)/.test(userEvent);
}
