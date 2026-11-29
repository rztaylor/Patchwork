// Pointer-based tap and drag for the editor panel's slots. Uses pointer events instead of HTML5
// drag-and-drop so the same code works with a mouse, a finger or a pen, and never starts the
// browser's own image drag.
export interface SlotDragOptions {
  /** Element holding the slots; slots carry data-slot="<index>". */
  container: HTMLElement;
  onTap: (index: number) => void;
  onDrop: (from: number, to: number) => void;
}

const THRESHOLD = 6;

export function enableSlotDrag(o: SlotDragOptions): () => void {
  const slotOf = (el: EventTarget | null): HTMLElement | null =>
    (el as HTMLElement | null)?.closest?.("[data-slot]") as HTMLElement | null;
  const indexOf = (el: HTMLElement) => Number(el.dataset.slot);

  let src: HTMLElement | null = null;
  let start = { x: 0, y: 0 };
  let dragging = false;
  let ghost: HTMLElement | null = null;
  let over: HTMLElement | null = null;

  const clearOver = () => { over?.classList.remove("is-drop-target"); over = null; };

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    const slot = slotOf(e.target);
    if (!slot) return;
    src = slot;
    start = { x: e.clientX, y: e.clientY };
    dragging = false;
    slot.setPointerCapture(e.pointerId);
  };

  const move = (e: PointerEvent) => {
    if (!src) return;
    if (!dragging) {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < THRESHOLD) return;
      dragging = true;
      src.classList.add("is-dragging");
      const r = src.getBoundingClientRect();
      ghost = src.cloneNode(true) as HTMLElement;
      ghost.classList.add("pthwk-drag-ghost");
      ghost.style.width = `${r.width}px`;
      ghost.style.height = `${r.height}px`;
      src.ownerDocument.body.appendChild(ghost);
    }
    if (ghost) {
      ghost.style.left = `${e.clientX}px`;
      ghost.style.top = `${e.clientY}px`;
    }
    const target = slotOf(src.ownerDocument.elementFromPoint(e.clientX, e.clientY));
    const next = target && target !== src && o.container.contains(target) ? target : null;
    if (next !== over) { clearOver(); over = next; over?.classList.add("is-drop-target"); }
  };

  const up = (e: PointerEvent) => {
    if (!src) return;
    const from = indexOf(src);
    const to = over ? indexOf(over) : -1;
    const wasDragging = dragging;
    src.classList.remove("is-dragging");
    if (src.hasPointerCapture(e.pointerId)) src.releasePointerCapture(e.pointerId);
    ghost?.remove();
    ghost = null;
    clearOver();
    src = null;
    dragging = false;
    if (e.type === "pointercancel") return;
    if (!wasDragging) o.onTap(from);
    else if (to >= 0) o.onDrop(from, to);
  };

  const noNativeDrag = (e: Event) => e.preventDefault();
  o.container.addEventListener("pointerdown", down);
  o.container.addEventListener("pointermove", move);
  o.container.addEventListener("pointerup", up);
  o.container.addEventListener("pointercancel", up);
  o.container.addEventListener("dragstart", noNativeDrag);
  return () => {
    o.container.removeEventListener("pointerdown", down);
    o.container.removeEventListener("pointermove", move);
    o.container.removeEventListener("pointerup", up);
    o.container.removeEventListener("pointercancel", up);
    o.container.removeEventListener("dragstart", noNativeDrag);
    ghost?.remove();
  };
}
