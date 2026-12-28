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

/**
 * Say the mouse has left `el`, so that Obsidian hides the tooltip it shows for it, or is about to show. The
 * browser itself says nothing when an element is removed, or while a drag holds the pointer.
 */
export function pointerLeft(el: Element): void {
  const Pointer = windowOf(el).PointerEvent;
  el.dispatchEvent(new Pointer("pointerout", { bubbles: true, pointerType: "mouse", isPrimary: true }));
}

/**
 * Say the mouse has left what it is over in `root`, so that no tooltip stays up for it: for just before `root`, or
 * what is in it, is taken off the page.
 */
export function hoverEnds(root: Element): void {
  // Not `:hover` alone: a popout's page is in quirks mode, where that finds only links.
  const labelled = root.querySelectorAll("[aria-label]:hover");
  // In page order, so the last is the innermost.
  const under = labelled[labelled.length - 1];
  if (under) pointerLeft(under);
}

/** Run once, on the next frame of the window `near` is in. Returns what cancels it, in that same window. */
export function nextFrame(near: Node, run: () => void): () => void {
  const win = windowOf(near);
  const id = win.requestAnimationFrame(run);
  return () => win.cancelAnimationFrame(id);
}

/**
 * Look for something that is about to be drawn, on each coming frame of the window `near` is in, and run `done`
 * with it, or with null once `ms` have passed without it (0: look once). Returns what stops looking.
 */
export function whenFound<T>(near: Node, find: () => T | null, ms: number, done: (found: T | null) => void): () => void {
  const until = performance.now() + ms;
  let cancel: () => void;
  const look = (): void => {
    const found = find();
    if (found === null && performance.now() < until) cancel = nextFrame(near, look);
    else done(found);
  };
  cancel = nextFrame(near, look);
  return () => cancel();
}

/**
 * Keep something running in the window `el` is in. `start` runs now, with that window, and again each
 * time `el` comes into the page of another one, once what it returned has stopped the run before.
 * Returns what stops it for good; calling that again does nothing.
 *
 * Obsidian tells of the move by giving `el` a class with a 0.01 s CSS animation of `outline-color`, which
 * starts each time `el` comes into a page. So `el` must not be one that can have an outline, which would
 * flash (a selected gallery), nor one whose class attribute is written whole (CodeMirror's own editor and
 * content elements): follow an element around it, or in it, instead. A theme or snippet that turns every
 * animation off also turns this off.
 */
export function followWindow(el: HTMLElement, start: (win: Window & typeof globalThis) => () => void): () => void {
  let stop = start(windowOf(el));
  const unfollow = el.onWindowMigrated(() => { stop(); stop = start(windowOf(el)); });
  let stopped = false;
  // Once only: Obsidian counts the listeners of an element, whoever added them, and takes its class off at none.
  return () => {
    if (stopped) return;
    stopped = true;
    unfollow();
    stop();
  };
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
