// Element checks that work in every window. Obsidian's `instanceOf` does this but is deprecated since
// Obsidian 1.16; a plain `instanceof HTMLElement` is wrong for an element in a popout window, whose
// HTMLElement is another window's (PAT-143).

/** Whether `n` is an HTML element, checked against the element's own window. */
export function isHTMLElement(n: unknown): n is HTMLElement {
  // No `instanceof Object` here: a popout window's nodes come from another window's Object.
  if (typeof n !== "object" || n === null || (n as Node).nodeType !== 1) return false;
  const win = (n as Node).ownerDocument?.defaultView;
  return n instanceof (win?.HTMLElement ?? HTMLElement);
}
