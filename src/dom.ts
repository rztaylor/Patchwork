// Element helpers that work in every window. For the check, Obsidian's `instanceOf` is deprecated since
// Obsidian 1.16. In a popout window an element can belong to either window's set of DOM types, so a
// plain `instanceof HTMLElement` is not enough on its own (PAT-143): check against both, as
// `instanceOf` does.

/** Whether `n` is an HTML element, from this window or from the window that shows it. */
export function isHTMLElement(n: unknown): n is HTMLElement {
  // No `instanceof Object` here: a popout window's nodes may come from another window's Object.
  if (typeof n !== "object" || n === null || (n as Node).nodeType !== 1) return false;
  if (n instanceof HTMLElement) return true;
  const own = (n as Node).ownerDocument?.defaultView?.HTMLElement;
  return !!own && n instanceof own;
}

/**
 * A div made in the document that shows `near`. Pictures are only ever moved into one of these: a picture
 * put in an element of another window's document, even for a moment, is fetched again.
 */
export function divIn(near: Node): HTMLDivElement {
  return (near.ownerDocument?.defaultView ?? window).createDiv();
}
