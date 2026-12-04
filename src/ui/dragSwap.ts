// Pointer-based tap and drag for the editor dialog. Uses pointer events instead of HTML5
// drag-and-drop so the same code works with a mouse, a finger or a pen, and never starts the
// browser's own image drag. Items are dragged onto drop targets anywhere inside `scope`, or, with
// `between`, into the gap before or after a target, shown by a marker in that gap.
export type Side = "before" | "after";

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
  /** side is set only with `between`: which half of the target (left or right) the pointer was over. */
  onDrop: (item: HTMLElement, target: HTMLElement, side?: Side) => void;
  /**
   * Drop between targets instead of onto them (an ordered row, such as a gallery). The target under the
   * pointer is outlined no longer; a marker shows the gap the item would land in.
   */
  between?: {
    /** False hides the marker for a gap where a drop would change nothing (next to the dragged item itself). */
    accepts?: (item: HTMLElement, target: HTMLElement, side: Side) => boolean;
  };
}

const THRESHOLD = 6;
/** How far from the pointer to look for a target when it is over the gap between two of them. */
const GAP_REACH = 14;

export function enableDrag(o: DragOptions): () => void {
  const closest = (el: EventTarget | null, sel: string): HTMLElement | null =>
    (el as HTMLElement | null)?.closest?.(sel) as HTMLElement | null;

  let src: HTMLElement | null = null;
  let start = { x: 0, y: 0 };
  let dragging = false;
  let ghost: HTMLElement | null = null;
  let over: HTMLElement | null = null;
  let side: Side | undefined;
  let marker: HTMLElement | null = null;
  let doc: Document | null = null;

  const clearOver = () => {
    over?.classList.remove("is-drop-target");
    over = null;
    side = undefined;
    if (marker) marker.style.display = "none";
  };

  const valid = (hit: HTMLElement | null, item: HTMLElement): hit is HTMLElement => !!hit && hit !== item && o.scope.contains(hit);

  /** The drop target at a point; between targets, the nearest one within GAP_REACH (gaps are thin). */
  const targetAt = (item: HTMLElement, x: number, y: number): HTMLElement | null => {
    const at = (px: number, py: number) => closest(item.ownerDocument.elementFromPoint(px, py), o.dropSelector);
    const hit = at(x, y);
    if (hit || !o.between) return valid(hit, item) ? hit : null;
    for (const [dx, dy] of [[-GAP_REACH, 0], [GAP_REACH, 0], [0, -GAP_REACH], [0, GAP_REACH]]) {
      const near = at(x + dx, y + dy);
      if (near) return valid(near, item) || near === item ? near : null;
    }
    return null;
  };

  const sideOf = (target: HTMLElement, x: number): Side => {
    const r = target.getBoundingClientRect();
    return x < r.left + r.width / 2 ? "before" : "after";
  };

  /** A neighbour target in the same row, on the given side, if there is one. */
  const neighbour = (target: HTMLElement, s: Side): DOMRect | null => {
    const sib = s === "before" ? target.previousElementSibling : target.nextElementSibling;
    if (!(sib instanceof HTMLElement) || !sib.matches(o.dropSelector)) return null;
    const a = target.getBoundingClientRect(), b = sib.getBoundingClientRect();
    return Math.abs(a.top - b.top) < a.height / 2 ? b : null;
  };

  /** Show the marker in the middle of the gap on `s` side of target. */
  const showMarker = (target: HTMLElement, s: Side) => {
    const r = target.getBoundingClientRect();
    const n = neighbour(target, s);
    const x = s === "before" ? (n ? (n.right + r.left) / 2 : r.left) : (n ? (r.right + n.left) / 2 : r.right);
    if (!marker) {
      marker = target.ownerDocument.createElement("div");
      marker.className = "pthwk-drop-marker";
      target.ownerDocument.body.appendChild(marker);
    }
    marker.style.display = "";
    marker.style.left = `${x}px`;
    marker.style.top = `${r.top}px`;
    marker.style.height = `${r.height}px`;
  };

  /** Point the drop at target (and, between targets, at one of its sides), or at nothing. */
  const aim = (item: HTMLElement, target: HTMLElement | null, x: number) => {
    let s: Side | undefined;
    if (target && o.between) {
      s = sideOf(target, x);
      if (target === item || (o.between.accepts && !o.between.accepts(item, target, s))) target = null;
    }
    if (target === over && s === side) return;
    clearOver();
    if (!target) return;
    over = target;
    side = s;
    if (s) showMarker(target, s);
    else target.classList.add("is-drop-target");
  };

  /** Forget the current drag completely (used on every way a drag can end). */
  const reset = () => {
    src?.classList.remove("is-dragging");
    ghost?.remove();
    ghost = null;
    clearOver();
    marker?.remove();
    marker = null;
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
    aim(src, targetAt(src, e.clientX, e.clientY), e.clientX);
  };

  function up(e: PointerEvent): void {
    if (!src) return;
    const item = src;
    const wasDragging = dragging;
    // Decide the drop target from where the pointer was released, not from the last hover: some
    // inputs (touch, fast pointers) send no move over the destination before the release.
    const hit = wasDragging ? targetAt(item, e.clientX, e.clientY) : null;
    if (hit) aim(item, hit, e.clientX);
    const target = over;
    const at = side;
    if (item.hasPointerCapture?.(e.pointerId)) item.releasePointerCapture(e.pointerId);
    reset();
    if (e.type === "pointercancel") return;
    if (!wasDragging) o.onTap(item);
    else if (target) o.onDrop(item, target, at);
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
