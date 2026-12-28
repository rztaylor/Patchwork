// What a screen reader is told of a picture whose focus point can be moved, by dragging or with the arrow keys: the
// Picture dialog's picture and the frame of the editor's Position view. The caller names the element.
import { focusWhere, type Point } from "../core/focus";

/** Mark `el` as a control that moves the focus point, now at `at`; null while there is none to move. */
export function describeFocus(el: HTMLElement, at: Point | null): void {
  el.setAttribute("role", at ? "slider" : "img");
  // A slider has one number, so it has the one across; the words, which are read out instead, have both.
  const values = { min: "0", max: "100", now: at && String(Math.round(at.x)), text: at && focusWhere(at) };
  for (const [name, value] of Object.entries(values)) {
    if (at && value !== null) el.setAttribute(`aria-value${name}`, value); else el.removeAttribute(`aria-value${name}`);
  }
}
