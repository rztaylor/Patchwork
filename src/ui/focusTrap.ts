// Keeping Tab inside a dialog: its focus stops, and moving between them with wrap-around at the ends.
import { tabTarget } from "../core/keyboard";

/** The controls Tab can reach inside `root`, in document order: shown, enabled and not taken out of the order. */
export function tabStops(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, [tabindex]"))
    .filter((n) => n.tabIndex >= 0 && !(n as HTMLButtonElement).disabled && !n.hasClass("patchwork-hidden") && n.getClientRects().length > 0);
}

/** Move focus for a Tab or Shift+Tab press to the next or previous of `stops`, wrapping at the ends. */
export function moveTab(e: KeyboardEvent, stops: HTMLElement[]): void {
  if (!stops.length) return;
  const active = stops.indexOf(stops[0].ownerDocument.activeElement as HTMLElement);
  const next = stops[tabTarget(active, stops.length, e.shiftKey)];
  e.preventDefault();
  next.focus({ preventScroll: true });
}
