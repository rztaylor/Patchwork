// Pure: keyboard movement in a grid of items, which picture of a block the cursor is on, and the
// name a picture is announced by. No DOM, no Obsidian imports.
import { isImageTarget, parseAlt } from "./params.ts";

/**
 * Where an arrow, Home or End key moves focus in a grid of `count` items laid out `cols` to a row.
 * Left and right run on across row ends; nothing wraps past the first or last item. Down into a
 * shorter last row lands on its last item. Null for any other key.
 */
export function gridStep(index: number, key: string, count: number, cols: number): number | null {
  if (count <= 0) return null;
  const c = Math.max(1, Math.floor(cols));
  const last = count - 1;
  switch (key) {
    case "ArrowRight": return Math.min(index + 1, last);
    case "ArrowLeft": return Math.max(index - 1, 0);
    case "ArrowDown": return index + c <= last ? index + c : Math.floor(index / c) === Math.floor(last / c) ? index : last;
    case "ArrowUp": return index - c >= 0 ? index - c : index;
    case "Home": return 0;
    case "End": return last;
    default: return null;
  }
}

/** The picture whose embed holds `offset`, or the last one starting before it; the first if none does. */
export function spanIndexAt(spans: readonly { from: number; to: number }[], offset: number): number {
  let found = 0;
  spans.forEach((s, i) => { if (s.from <= offset) found = i; });
  return found;
}

/** The last part of a path or address, without a query, decoded where possible. */
function fileName(src: string): string {
  const last = src.split(/[?#]/)[0].split(/[\\/]/).pop() ?? "";
  try { return decodeURIComponent(last); } catch { return last; }
}

/**
 * What a picture is called for assistive technology: its caption (from the embed's alt text), or its
 * file name. An alt that is only a file name, as Obsidian writes when there is no caption, is not a caption.
 */
export function pictureName(alt: string | null, src: string): string {
  const caption = alt ? parseAlt(alt).caption : undefined;
  if (caption && !isImageTarget(caption)) return caption;
  return fileName(src);
}

/**
 * A Tab order with the items of one group moved to just after the last anchor item, so controls that act
 * on a selection come straight after it. Unchanged when there is no anchor or the group is empty.
 */
export function groupAfterAnchor<T>(items: readonly T[], inGroup: (t: T) => boolean, isAnchor: (t: T) => boolean): T[] {
  const group = items.filter(inGroup);
  const rest = items.filter((t) => !inGroup(t));
  let after = -1;
  rest.forEach((t, i) => { if (isAnchor(t)) after = i; });
  if (!group.length || after < 0) return items.slice();
  return [...rest.slice(0, after + 1), ...group, ...rest.slice(after + 1)];
}
