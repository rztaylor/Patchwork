// Element helpers that work in every window. For the check, Obsidian's `instanceOf` is deprecated since
// Obsidian 1.16. In a popout window an element can belong to either window's set of DOM types, so a
// plain `instanceof HTMLElement` is not enough on its own (PAT-143): check against both, as
// `instanceOf` does.

/** Whether `n` is an HTML element, from this window or from the window that shows it. */
export function isHTMLElement(n: unknown): n is HTMLElement {
  // No `instanceof Object` here: a popout window's nodes may come from another window's Object.
  if (typeof n !== "object" || n === null || (n as Node).nodeType !== 1) return false;
  return n instanceof HTMLElement || n instanceof windowOf(n as Node).HTMLElement;
}

/**
 * The window `node` is in now, for its frames, timers and observers. The plain globals are the main
 * window's, which draws no frames while it is minimised or covered, and may not report another window's
 * sizes while nothing in it changes. An element not in a page yet is in the window it was made in,
 * usually the main one, and a pane can be moved to another window: what outlives that uses `followWindow`.
 */
export function windowOf(node: Node): Window & typeof globalThis {
  return (node.ownerDocument ?? node as Document).defaultView ?? window;
}

/** Run once, on the next frame of the window `near` is in. Returns what cancels it, in that same window. */
export function nextFrame(near: Node, run: () => void): () => void {
  const win = windowOf(near);
  const id = win.requestAnimationFrame(run);
  return () => win.cancelAnimationFrame(id);
}

/**
 * Keep something running in the window `el` is in. `start` runs now, with that window, and again each
 * time `el` comes into the page of another one, once what it returned has stopped the run before.
 * Returns what stops it for good. Obsidian tells of the move by a class it adds to `el`, so `el` must
 * not be one whose class attribute is written whole (CodeMirror's own editor and content elements are).
 */
export function followWindow(el: HTMLElement, start: (win: Window & typeof globalThis) => () => void): () => void {
  let stop = start(windowOf(el));
  const unfollow = el.onWindowMigrated(() => { stop(); stop = start(windowOf(el)); });
  return () => { unfollow(); stop(); };
}

/** Run each time children are added to or removed from `el` (or, with `deep`, anything in it). Returns what stops it. */
export function watchChildren(el: HTMLElement, deep: boolean, run: () => void): () => void {
  return followWindow(el, (win) => {
    const mo = new win.MutationObserver(run);
    mo.observe(el, { childList: true, subtree: deep });
    return () => mo.disconnect();
  });
}

/**
 * A div made in the document that shows `near`, for anything a picture is moved into: a picture put in an
 * element of another window's document, even for a moment, is loaded again.
 */
export function divIn(near: Node): HTMLDivElement {
  return windowOf(near).createDiv();
}
