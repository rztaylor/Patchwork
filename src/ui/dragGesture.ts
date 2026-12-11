// One pointer drag gesture, shared by rearranging pictures in the editor dialog (dragSwap.ts) and dragging
// a picture in the note (livePreview/pictureDrag.ts): the press, the distance that turns it into a drag,
// the preview that follows the pointer, and the end (drop, tap or cancel). It owns its listeners and
// pointer capture and removes them on every way a gesture ends, including the plugin unloading mid-drag
// (`cancelDrags`). What a drag aims at and what a drop does stay with the caller. Pointer events cover
// mouse, pen and touch alike.

export type GestureEnd = "drop" | "tap" | "cancel";

export interface GestureOptions {
  /** The press that may become a drag. */
  press: PointerEvent;
  /** Takes the pointer capture at the press, so the gesture's events keep arriving. */
  captor: HTMLElement;
  /** How far, in px, the pointer must move before the press becomes a drag. */
  threshold: number;
  /** Escape cancels the gesture. */
  escape?: boolean;
  /** Losing the pointer capture cancels the gesture (other than to `capture`). */
  cancelOnLostCapture?: boolean;
  /**
   * The press became a drag. May return the preview, already in the document: it follows the pointer
   * through the CSS variables `--patchwork-drag-x` and `--patchwork-drag-y`, offset by `previewOffset`, and
   * is removed when the gesture ends.
   */
  onStart(): HTMLElement | null;
  /** The pointer moved while dragging. */
  onMove(x: number, y: number): void;
  /**
   * The gesture ended: released while dragging (drop), released before it became a drag (tap), or
   * cancelled. By then its listeners, capture and preview are gone.
   */
  onEnd(end: GestureEnd, x: number, y: number): void;
  /** How far below and right of the pointer the preview's corner sits. */
  previewOffset?: number;
}

export interface Gesture {
  /** Whether the press has become a drag. */
  readonly dragging: boolean;
  /** Move the pointer capture to `el` (one that outlives the element pressed). */
  capture(el: HTMLElement): void;
  /** End the gesture as cancelled, if it has not ended. */
  cancel(): void;
}

const active = new Set<Gesture>();

/** Cancel every gesture in progress: the plugin is unloading. */
export function cancelDrags(): void {
  for (const g of Array.from(active)) g.cancel();
}

/** Follow a press: it becomes a drag once the pointer has moved `threshold` px. */
export function startGesture(o: GestureOptions): Gesture {
  const id = o.press.pointerId;
  const doc = o.captor.ownerDocument;
  const offset = o.previewOffset ?? 0;
  let captor = o.captor;
  let dragging = false;
  let ended = false;
  let preview: HTMLElement | null = null;

  const place = (x: number, y: number) => preview?.setCssProps({ "--patchwork-drag-x": `${x + offset}px`, "--patchwork-drag-y": `${y + offset}px` });

  const end = (how: GestureEnd, x: number, y: number) => {
    if (ended) return;
    ended = true;
    active.delete(gesture);
    doc.removeEventListener("pointermove", move, true);
    doc.removeEventListener("pointerup", up, true);
    doc.removeEventListener("pointercancel", cancelled, true);
    doc.removeEventListener("keydown", key, true);
    captor.removeEventListener("lostpointercapture", lost);
    try { if (captor.hasPointerCapture(id)) captor.releasePointerCapture(id); } catch { /* already gone */ }
    preview?.remove();
    preview = null;
    o.onEnd(how, x, y);
  };

  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    if (!dragging) {
      if (Math.hypot(e.clientX - o.press.clientX, e.clientY - o.press.clientY) < o.threshold) return;
      dragging = true;
      preview = o.onStart();
    }
    place(e.clientX, e.clientY);
    o.onMove(e.clientX, e.clientY);
  };
  const up = (e: PointerEvent) => { if (e.pointerId === id) end(dragging ? "drop" : "tap", e.clientX, e.clientY); };
  const cancelled = (e: PointerEvent) => { if (e.pointerId === id) end("cancel", e.clientX, e.clientY); };
  const key = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    end("cancel", o.press.clientX, o.press.clientY);
  };
  const lost = () => { if (o.cancelOnLostCapture) end("cancel", o.press.clientX, o.press.clientY); };

  const gesture: Gesture = {
    get dragging() { return dragging; },
    capture(el) {
      if (ended || el === captor) return;
      try { el.setPointerCapture(id); } catch { return; /* the old captor keeps it */ }
      captor.removeEventListener("lostpointercapture", lost);
      captor = el;
      captor.addEventListener("lostpointercapture", lost);
    },
    cancel() { end("cancel", o.press.clientX, o.press.clientY); },
  };

  active.add(gesture);
  try { captor.setPointerCapture(id); } catch { /* not capturable: the document listeners cover it */ }
  // Listened for on the document, so events still arrive if the pressed element is redrawn or removed.
  doc.addEventListener("pointermove", move, true);
  doc.addEventListener("pointerup", up, true);
  doc.addEventListener("pointercancel", cancelled, true);
  if (o.escape) doc.addEventListener("keydown", key, true);
  captor.addEventListener("lostpointercapture", lost);
  return gesture;
}
