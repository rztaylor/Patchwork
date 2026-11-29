// Pointer-based tap and drag for the editor dialog. Uses pointer events instead of HTML5
// drag-and-drop so the same code works with a mouse, a finger or a pen, and never starts the
// browser's own image drag. Items are dragged onto drop targets anywhere inside `scope`.
export interface DragOptions {
  /** Element that listens for pointer events (items live inside it). */
  container: HTMLElement;
  /** Everything a drop may land in (the whole dialog). */
  scope: HTMLElement;
  /** CSS selector for draggable items inside the container. */
  itemSelector: string;
  /** CSS selector for valid drop targets inside the scope. */
  dropSelector: string;
  onTap: (item: HTMLElement) => void;
  onDrop: (item: HTMLElement, target: HTMLElement) => void;
}

const THRESHOLD = 6;

export function enableDrag(o: DragOptions): () => void {
  const closest = (el: EventTarget | null, sel: string): HTMLElement | null =>
    (el as HTMLElement | null)?.closest?.(sel) as HTMLElement | null;

  let src: HTMLElement | null = null;
  let start = { x: 0, y: 0 };
  let dragging = false;
  let ghost: HTMLElement | null = null;
  let over: HTMLElement | null = null;
  let doc: Document | null = null;

  const clearOver = () => { over?.classList.remove("is-drop-target"); over = null; };

  /** Forget the current drag completely (used on every way a drag can end). */
  const reset = () => {
    src?.classList.remove("is-dragging");
    ghost?.remove();
    ghost = null;
    clearOver();
    doc?.removeEventListener("pointerup", up, true);
    doc?.removeEventListener("pointercancel", up, true);
    src = null;
    dragging = false;
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const item = closest(e.target, o.itemSelector);
    if (!item || !o.container.contains(item)) return;
    // Ignore presses on a button that sits inside the item (e.g. a slot's remove button), but not
    // when the item itself is the button (a tray tile).
    const button = (e.target as HTMLElement).closest("button");
    if (button && button !== item) return;
    reset(); // a leftover drag (lost pointer-up) never survives a new press
    src = item;
    doc = item.ownerDocument;
    start = { x: e.clientX, y: e.clientY };
    dragging = false;
    try { item.setPointerCapture(e.pointerId); } catch { /* not capturable: document listeners cover it */ }
    // Catch the end of the gesture even if the item no longer receives it.
    doc.addEventListener("pointerup", up, true);
    doc.addEventListener("pointercancel", up, true);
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
    const hit = closest(src.ownerDocument.elementFromPoint(e.clientX, e.clientY), o.dropSelector);
    const next = hit && hit !== src && o.scope.contains(hit) ? hit : null;
    if (next !== over) { clearOver(); over = next; over?.classList.add("is-drop-target"); }
  };

  function up(e: PointerEvent): void {
    if (!src) return;
    const item = src;
    const wasDragging = dragging;
    // Decide the drop target from where the pointer was released, not from the last hover: some
    // inputs (touch, fast pointers) send no move over the destination before the release.
    const hit = wasDragging ? closest(item.ownerDocument.elementFromPoint(e.clientX, e.clientY), o.dropSelector) : null;
    const target = hit && hit !== item && o.scope.contains(hit) ? hit : over;
    if (item.hasPointerCapture?.(e.pointerId)) item.releasePointerCapture(e.pointerId);
    reset();
    if (e.type === "pointercancel") return;
    if (!wasDragging) o.onTap(item);
    else if (target) o.onDrop(item, target);
  }

  // A drag also ends if the item loses its pointer capture or the window loses focus.
  const lost = () => reset();

  const noNativeDrag = (e: Event) => e.preventDefault();
  o.container.addEventListener("pointerdown", down);
  o.container.addEventListener("pointermove", move);
  o.container.addEventListener("pointerup", up);
  o.container.addEventListener("pointercancel", up);
  o.container.addEventListener("lostpointercapture", lost);
  o.container.addEventListener("dragstart", noNativeDrag);
  return () => {
    reset();
    o.container.removeEventListener("pointerdown", down);
    o.container.removeEventListener("pointermove", move);
    o.container.removeEventListener("pointerup", up);
    o.container.removeEventListener("pointercancel", up);
    o.container.removeEventListener("lostpointercapture", lost);
    o.container.removeEventListener("dragstart", noNativeDrag);
  };
}
