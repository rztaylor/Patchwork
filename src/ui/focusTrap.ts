// Keeping Tab inside a dialog: its focus stops, and moving between them with wrap-around at the ends.

/** The controls Tab can reach inside `root`, in document order: shown, enabled and not taken out of the order. */
export function tabStops(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, [tabindex]"))
    .filter((n) => n.tabIndex >= 0 && !(n as HTMLButtonElement).disabled && !n.hasClass("patchwork-hidden") && n.getClientRects().length > 0);
}

/** Move focus for a Tab or Shift+Tab press to the next or previous of `stops`, wrapping at the ends. */
export function moveTab(e: KeyboardEvent, stops: HTMLElement[]): void {
  if (!stops.length) return;
  const n = stops.length;
  const active = stops.indexOf(stops[0].ownerDocument.activeElement as HTMLElement);
  const next = active === -1 ? stops[e.shiftKey ? n - 1 : 0] : stops[(active + (e.shiftKey ? -1 : 1) + n) % n];
  e.preventDefault();
  next.focus({ preventScroll: true });
}
