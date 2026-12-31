// Keeping a note where it was across the lightbox (PAT-191, PAT-192) and the dialogs (PAT-285). When the viewer closes, focus
// goes back to the editor, and CodeMirror (or Obsidian) may then scroll the text cursor into view,
// which can be far from the picture that was opened. `preventScroll` only stops the browser's own
// scrolling, so we note every scrolled box above the picture when the viewer opens and put them
// back after focus returns. Pure: works on anything shaped like an element, so it is testable
// without a DOM.

/** The parts of an element this needs. An `HTMLElement` fits. */
export interface ScrollBox {
  scrollTop: number;
  scrollLeft: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
  readonly scrollWidth: number;
  readonly clientWidth: number;
  readonly parentElement: ScrollBox | null;
}

/** Where one box was scrolled to. */
export interface ScrollMark<T extends ScrollBox = ScrollBox> { box: T; top: number; left: number }

const scrollable = (b: ScrollBox) => b.scrollHeight > b.clientHeight || b.scrollWidth > b.clientWidth;

/**
 * The scroll position of every box that can scroll, from each start up through its ancestors. A box
 * reached from more than one start is noted once. Missing starts are skipped.
 */
export function markScroll<T extends ScrollBox>(starts: readonly (T | null | undefined)[]): ScrollMark<T>[] {
  const seen = new Set<ScrollBox>();
  const marks: ScrollMark<T>[] = [];
  for (const start of starts) {
    // An element's parents are elements too, so every box reached is a T.
    for (let b = start as ScrollBox | null | undefined; b; b = b.parentElement) {
      if (seen.has(b)) break; // the rest of this chain is already noted
      seen.add(b);
      if (scrollable(b)) marks.push({ box: b as T, top: b.scrollTop, left: b.scrollLeft });
    }
  }
  return marks;
}

/** Put every noted box back where it was. Returns whether any of them had moved. */
export function restoreScroll(marks: readonly ScrollMark[]): boolean {
  let moved = false;
  for (const m of marks) {
    if (m.box.scrollTop !== m.top) { m.box.scrollTop = m.top; moved = true; }
    if (m.box.scrollLeft !== m.left) { m.box.scrollLeft = m.left; moved = true; }
  }
  return moved;
}
