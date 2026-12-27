// Keeping Tab inside a dialog: its focus stops, and moving between them with wrap-around at the ends. Also
// keeping focus where it was when a dialog or the settings popover redraws.
import { tabTarget } from "../core/keyboard";

/** The controls Tab can reach inside `root`, in document order: shown, not switched off and not taken out of the order. */
export function tabStops(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, [tabindex]"))
    .filter((n) => n.tabIndex >= 0 && !(n as HTMLButtonElement).disabled && !n.closest("[inert]") && !n.hasClass("patchwork-hidden") && n.getClientRects().length > 0);
}

/** Move focus for a Tab or Shift+Tab press to the next or previous of `stops`, wrapping at the ends. */
export function moveTab(e: KeyboardEvent, stops: HTMLElement[]): void {
  e.preventDefault(); // with nowhere to go, focus stays: it never leaves for what is behind
  if (!stops.length) return;
  const active = stops.indexOf(stops[0].ownerDocument.activeElement as HTMLElement);
  const next = stops[tabTarget(active, stops.length, e.shiftKey)];
  next.focus({ preventScroll: true });
}

/**
 * Redraw part of a dialog or popover without losing keyboard focus, which Escape, Undo and the other
 * shortcuts depend on (PAT-166). If focus was inside `area`, the control it was on is found again after
 * `redraw` by `findAgain` (given the old control, it returns the new one, or null), else by the common marks:
 * a `data-key`, an `aria-label` or the first class. A picked choice is redrawn under its new value, so a
 * `data-key` of `group:value` falls back to the pressed button of its group. With nothing found, `fallback`
 * takes the focus.
 */
export function redrawKeepingFocus(area: HTMLElement, fallback: HTMLElement, redraw: () => void, findAgain?: (was: HTMLElement) => HTMLElement | null): void {
  const was = area.ownerDocument.activeElement as HTMLElement | null;
  const inside = !!was && area.contains(was);
  redraw();
  if (!inside || !was) return;
  /** Focus `n`; false if it cannot take it (switched off, say). */
  const land = (n: HTMLElement | null | undefined): boolean => { n?.focus({ preventScroll: true }); return !!n && area.ownerDocument.activeElement === n; };
  if (land(findAgain?.(was))) return;
  const selectors: string[] = [];
  const key = was.dataset.key;
  if (key) {
    selectors.push(`[data-key="${CSS.escape(key)}"]`);
    const group = /^([a-z-]+):/.exec(key)?.[1];
    if (group) selectors.push(`[data-key^="${group}:"].is-active`);
  }
  const label = was.getAttribute("aria-label");
  if (label) selectors.push(`[aria-label="${CSS.escape(label)}"]`);
  if (was.classList.length) selectors.push(`.${CSS.escape(was.classList[0])}`);
  for (const selector of selectors) {
    if (land(area.querySelector<HTMLElement>(selector))) return;
  }
  fallback.focus({ preventScroll: true });
}
