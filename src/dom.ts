// Element checks that work in every window. Obsidian's `instanceOf` does this but is deprecated since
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
