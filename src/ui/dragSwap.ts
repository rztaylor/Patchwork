// Pointer-based tap and drag for the editor dialog, on the shared gesture in dragGesture.ts. Uses pointer
// events instead of HTML5 drag-and-drop so the same code works with a mouse, a finger or a pen, and never
// starts the browser's own image drag. Items are dragged onto drop targets anywhere inside `scope`, or, with
// `between`, into the gap before or after a target, shown by a marker in that gap.
import { dropSide, markerX, sameRow, type Side } from "../core/arrange";
import { startGesture, type Gesture } from "./dragGesture";
import { isHTMLElement } from "../dom";
export type { Side };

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

  let over: HTMLElement | null = null;
  let side: Side | undefined;
  let marker: HTMLElement | null = null;

  const clearOver = () => {
    over?.classList.remove("is-drop-target");
    over = null;
    side = undefined;
    marker?.hide();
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

  /** A neighbour target in the same row, on the given side, if there is one. */
  const neighbour = (target: HTMLElement, s: Side): DOMRect | null => {
    const sib = s === "before" ? target.previousElementSibling : target.nextElementSibling;
    if (!isHTMLElement(sib) || !sib.matches(o.dropSelector)) return null;
    const b = sib.getBoundingClientRect();
    return sameRow(target.getBoundingClientRect(), b) ? b : null;
  };

  /** Show the marker in the middle of the gap on `s` side of target. */
  const showMarker = (target: HTMLElement, s: Side) => {
    const r = target.getBoundingClientRect();
    const x = markerX(s, r, neighbour(target, s));
    if (!marker) {
      marker = createDiv();
      marker.className = "patchwork-drop-marker";
      target.ownerDocument.body.appendChild(marker);
    }
    marker.show();
    marker.style.left = `${x}px`;
    marker.style.top = `${r.top}px`;
    marker.style.height = `${r.height}px`;
  };

  /** Point the drop at target (and, between targets, at one of its sides), or at nothing. */
  const aim = (item: HTMLElement, target: HTMLElement | null, x: number) => {
    let s: Side | undefined;
    if (target && o.between) {
      s = dropSide(x, target.getBoundingClientRect());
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

  let gesture: Gesture | null = null;

  /** Forget the drop's aim and marker (on every way a drag ends). */
  const clearAim = () => {
    clearOver();
    marker?.remove();
    marker = null;
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const item = closest(e.target, o.itemSelector);
    if (!item || !o.container.contains(item)) return;
    // Ignore presses on a button that sits inside the item (e.g. a slot's remove button), but not
    // when the item itself is the button (a tray tile).
    const button = (e.target as HTMLElement).closest("button");
    if (button && button !== item) return;
    gesture?.cancel(); // a leftover drag (lost pointer-up) never survives a new press
    gesture = startGesture({
      press: e,
      captor: item,
      threshold: THRESHOLD,
      cancelOnLostCapture: true,
      onStart: () => {
        const r = item.getBoundingClientRect();
        // Copied before the item is dimmed, so the preview is not dimmed with it.
        const ghost = item.cloneNode(true) as HTMLElement;
        ghost.classList.remove("is-selected", "is-drop-target");
        ghost.classList.add("patchwork-slot-ghost");
        ghost.setCssProps({ width: `${r.width}px`, height: `${r.height}px` });
        item.classList.add("is-dragging");
        item.ownerDocument.body.appendChild(ghost);
        return ghost;
      },
      onMove: (x, y) => aim(item, targetAt(item, x, y), x),
      onEnd: (how, x, y) => {
        gesture = null;
        item.classList.remove("is-dragging");
        // Decide the drop target from where the pointer was released, not from the last hover: some
        // inputs (touch, fast pointers) send no move over the destination before the release.
        const hit = how === "drop" ? targetAt(item, x, y) : null;
        if (hit) aim(item, hit, x);
        const target = over;
        const at = side;
        clearAim();
        if (how === "tap") o.onTap(item);
        else if (how === "drop" && target) o.onDrop(item, target, at);
      },
    });
  };

  const noNativeDrag = (e: Event) => e.preventDefault();
  o.container.addEventListener("pointerdown", down);
  o.container.addEventListener("dragstart", noNativeDrag);
  return () => {
    gesture?.cancel();
    o.container.removeEventListener("pointerdown", down);
    o.container.removeEventListener("dragstart", noNativeDrag);
  };
}
