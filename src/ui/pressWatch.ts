// Whether a mouse button, finger or pen is down on a dialog: a drag, or a click that is not done yet. The
// editor dialog asks before it redraws, as a redraw takes the pressed control off the page.

export interface PressWatch {
  /** Whether anything pressed inside the dialog is still down. */
  readonly down: boolean;
  stop(): void;
}

/**
 * Watch presses that start inside `el`; `onEnd` is called as each ends, wherever in `doc` it is let go. `doc`
 * is the document `el` is shown in: an element not on the page yet may belong to another window's.
 */
export function watchPresses(el: HTMLElement, doc: Document, onEnd: () => void): PressWatch {
  const pressed = new Set<number>();
  const down = (e: PointerEvent) => { pressed.add(e.pointerId); };
  const up = (e: PointerEvent) => { if (pressed.delete(e.pointerId)) onEnd(); };
  // A press can end unseen (on a scrollbar, or with a system menu over it): the next move with no button down ends it.
  const move = (e: PointerEvent) => { if (!e.buttons) up(e); };
  el.addEventListener("pointerdown", down, true);
  doc.addEventListener("pointerup", up, true);
  doc.addEventListener("pointercancel", up, true);
  doc.addEventListener("pointermove", move, true);
  return {
    get down() { return pressed.size > 0; },
    stop() {
      el.removeEventListener("pointerdown", down, true);
      doc.removeEventListener("pointerup", up, true);
      doc.removeEventListener("pointercancel", up, true);
      doc.removeEventListener("pointermove", move, true);
    },
  };
}
