// Slim lightbox for images inside our galleries and collages. Plain DOM, no dependencies.
// Click or tap an image to see it alone, fit to the screen; step with arrows, swipe or the
// buttons; zoom with the wheel, pinch, double-click or double-tap; Escape, the close button or a tap on
// the background closes it. When its note moves to another window, it goes along (PAT-263).
import { followWindow, hoverEnds, windowOf } from "../dom";
import { captionBox, shownCaption } from "../core/caption";
import { pictureName, tabTarget } from "../core/keyboard";
import { EDITOR, embedCaption, embedHost, isOwn, notePlace } from "../gallery/embeds";
import { markScroll, restoreScroll, type ScrollMark } from "../core/scroll";
import {
  MAX_SCALE, MIN_SCALE, classifySwipe, clamp, clampPan, distance, inNoteOrder, isDoubleTap, midpoint, pinchTo, scaleFromWheel, stepIndex, zoomAt, type Tap,
  type PinchStart, type Point,
} from "../core/zoom";

/**
 * Elements whose images open the lightbox (and whose images form the navigation set). A collage comes
 * first: pictures past its ninth are drawn as a gallery inside it, and step with the rest of it.
 */
const COLLAGE = ".patchwork-collage-callout";
const GALLERY = ".patchwork-gallery";

/**
 * One picture: its address, its caption if any, a name (caption or file name) for its alt text, and whether
 * it is one Obsidian inverts in dark mode (a link ending `#invert`, from Obsidian 1.16).
 */
export interface LightboxEntry { src: string; caption?: string; name: string; invert?: boolean }

let open: Lightbox | null = null;
let labelCount = 0;
let enabled: () => boolean = () => true;
/**
 * Called when a click opens a picture of `block` (its gallery or collage element): in the editor it moves
 * the cursor beside the block and returns the element to give focus back to on close (PAT-191).
 */
export type OpenFromBlock = (block: HTMLElement, clientY: number) => HTMLElement | null;
let openFromBlock: OpenFromBlock = () => null;

/**
 * Let the plugin switch the lightbox off (setting) without removing the click handler, and say what a
 * click on a picture in the editor does to the cursor.
 */
export function configureLightbox(isEnabled: () => boolean, onOpenFromBlock: OpenFromBlock = () => null): void {
  enabled = isEnabled;
  openFromBlock = onOpenFromBlock;
}

function captionOf(img: HTMLImageElement): string | undefined {
  // The same rule as captions in the note: never parameters, a width or a file name.
  return shownCaption(img.dataset.patchworkCaption) ?? embedCaption(embedHost(img));
}

/**
 * The gallery or collage an image belongs to, the images it opens with (that block's own) and its place among
 * them. A collage can embed a note: what is in that note belongs to the note's own blocks, or to none.
 */
function groupOf(img: HTMLImageElement): { block: HTMLElement; entries: LightboxEntry[]; index: number } | null {
  const block = [COLLAGE, GALLERY].map((s) => img.closest<HTMLElement>(s)).find((b) => b && isOwn(b, img));
  if (!block || img.closest("a")) return null;
  // A collage's title is in the page but hidden, and a picture in it is not one the collage shows (PAT-257).
  const shown = block.matches(COLLAGE) ? block.querySelector(":scope > .callout-content") ?? block : block;
  // Collage cells are drawn band by band; each carries its place in the note. A missing file has no address
  // (its empty cell in a Live Preview gallery), and there is nothing of it to show.
  const imgs = inNoteOrder(Array.from(shown.querySelectorAll("img")).filter((i) => i.hasAttribute("src") && isOwn(shown, i)), notePlace);
  const index = imgs.indexOf(img);
  if (index < 0) return null;
  const entries = imgs.map((i) => {
    const caption = captionOf(i);
    const file = embedHost(i).getAttribute("src") ?? i.src;
    // Inverted in the note (by Obsidian's rule for its own embeds, or Patchwork's for a gallery it draws): the same here.
    const invert = getComputedStyle(i).filter.includes("invert(");
    return { src: i.currentSrc || i.src, caption, name: caption ?? pictureName(null, file), invert };
  });
  return { block, entries, index };
}

/**
 * Open the lightbox on `entries`, starting at `index` (used by the command for the block at the cursor), in the
 * window of `note`, the element of the page it is opened from. It follows the tab that element is in to another window.
 * `origin` is the picture it opens from, if any: the note is kept scrolled where it is around it.
 * `returnFocus`, if given, gets focus when the viewer closes, instead of what had it before.
 */
export function openLightbox(note: Element, entries: LightboxEntry[], index: number, origin?: Element, returnFocus?: HTMLElement | null): void {
  if (!entries.length) return;
  open?.close();
  open = new Lightbox(note, entries, Math.min(Math.max(index, 0), entries.length - 1), () => { open = null; }, origin, returnFocus ?? undefined);
}

/**
 * Capture-phase click handler. Returns without doing anything for images that are not in one of
 * our groups, so Obsidian's own behaviour is untouched there.
 */
export function handleImageClick(e: MouseEvent): void {
  try {
    if (!enabled()) return;
    const target = e.target as Element | null;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!target?.closest) return;
    // A picture's drag grip sits on the picture: pressing it never opens the lightbox.
    if (target.closest(".patchwork-drag-grip")) return;
    // Tag names, not instanceof: a popout window has its own element classes.
    const img = target.tagName === "IMG"
      ? (target as HTMLImageElement)
      : (target.closest(".patchwork-cell, .patchwork-collage-cell")?.querySelector("img") ?? null);
    if (!img) return;
    const found = groupOf(img);
    if (!found) return;
    e.preventDefault();
    e.stopPropagation(); // keeps Obsidian's own in-place zoom from also firing
    e.stopImmediatePropagation();
    const returnFocus = openFromBlock(found.block, e.clientY);
    openLightbox(img, found.entries, found.index, img, returnFocus);
  } catch (err) {
    console.warn("Patchwork: lightbox failed, leaving default behaviour", err);
  }
}

/** Enter or Space on a focused picture (Reading view makes them focusable) opens it, as a click does. */
export function handleImageKey(e: KeyboardEvent): void {
  try {
    if (!enabled() || (e.key !== "Enter" && e.key !== " ") || e.metaKey || e.ctrlKey || e.altKey) return;
    const cell = (e.target as Element | null)?.closest?.(".patchwork-cell, .patchwork-collage-cell");
    if (!cell || cell !== e.target) return;
    const img = cell.querySelector("img");
    const found = img ? groupOf(img) : null;
    if (!found) return;
    e.preventDefault();
    e.stopPropagation();
    openLightbox(cell, found.entries, found.index, cell);
  } catch (err) {
    console.warn("Patchwork: lightbox failed", err);
  }
}

export function closeLightbox(): void { open?.close(); }

class Lightbox {
  private root: HTMLElement;
  private stage: HTMLElement;
  private img: HTMLImageElement;
  private prevBtn: HTMLButtonElement;
  private nextBtn: HTMLButtonElement;
  private counter: HTMLElement;
  private captionEl: HTMLElement;
  private captionText: HTMLElement;
  private previousFocus: Element | null;
  /** Where the note (and anything else scrolled around the picture) was when the viewer opened. */
  private scrollMarks: ScrollMark<Element>[];

  /** The window it is shown in now. */
  private doc: Document;
  /** The tab of the note it was opened from; null outside one (a hover preview, or a canvas card in a frame of its own). */
  private tab: HTMLElement | null;
  /** Stops following the note, and listening in the window it is shown in. */
  private leave: () => void;
  private closed = false;

  private i: number;
  private scale = 1;
  private t: Point = { x: 0, y: 0 };

  // Pointer gesture state
  private pointers = new Map<number, Point>();
  /** Where a one-pointer press started, and whether it was on the picture (pointer capture hides that later). */
  private dragStart: { p: Point; t: Point; time: number; onImage: boolean } | null = null;
  private pinch: PinchStart | null = null;
  private moved = false;
  /** The last touch or pen tap on the picture, for a double-tap. */
  private lastTap: Tap | null = null;

  constructor(
    note: Element, private entries: LightboxEntry[], index: number, private onClose: () => void,
    private origin?: Element, private returnFocus?: HTMLElement,
  ) {
    this.i = index;
    this.doc = note.ownerDocument;
    this.tab = note.closest<HTMLElement>(".workspace-leaf-content");
    this.previousFocus = this.doc.activeElement;
    this.scrollMarks = markScroll<Element>([origin, this.previousFocus]);

    const el = (tag: keyof HTMLElementTagNameMap, cls: string): HTMLElement => createEl(tag, { cls });
    const button = (cls: string, label: string, text: string, fn: () => void) => {
      const b = el("button", `patchwork-lb-btn ${cls}`) as HTMLButtonElement;
      b.type = "button";
      b.setAttribute("aria-label", label);
      b.textContent = text;
      b.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
      b.addEventListener("pointerdown", (e) => e.stopPropagation());
      return b;
    };

    this.root = el("div", "patchwork-lightbox");
    this.root.tabIndex = -1;
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-modal", "true");
    // Named through a hidden label, not aria-label: Obsidian shows a hover tooltip for every
    // aria-label, and one for the whole screen stayed behind after the viewer closed (PAT-60).
    const label = el("span", "patchwork-sr-only");
    label.id = `patchwork-lb-label-${++labelCount}`;
    label.textContent = "Image viewer";
    this.root.setAttribute("aria-labelledby", label.id);
    this.stage = el("div", "patchwork-lb-stage");
    this.img = el("img", "patchwork-lb-img") as HTMLImageElement;
    this.img.draggable = false;
    this.img.alt = "";
    this.stage.appendChild(this.img);
    this.prevBtn = button("patchwork-lb-prev", "Previous image", "‹", () => this.step(-1));
    this.nextBtn = button("patchwork-lb-next", "Next image", "›", () => this.step(1));
    const closeBtn = button("patchwork-lb-close", "Close", "×", () => this.close());
    this.counter = el("div", "patchwork-lb-counter");
    this.captionEl = el("div", "patchwork-lb-caption");
    this.captionText = el("span", "patchwork-lb-caption-text");
    this.captionEl.appendChild(this.captionText);
    this.root.append(label, this.stage, this.prevBtn, this.nextBtn, closeBtn, this.counter, this.captionEl);

    this.root.addEventListener("wheel", this.onWheel, { passive: false });
    this.root.addEventListener("pointerdown", (e) => { this.pressedImage = e.target === this.img; });
    this.root.addEventListener("click", this.onBackgroundClick);
    this.root.addEventListener("dblclick", this.onDoubleClick);
    this.stage.addEventListener("pointerdown", this.onPointerDown);
    this.stage.addEventListener("pointermove", this.onPointerMove);
    this.stage.addEventListener("pointerup", this.onPointerUp);
    this.stage.addEventListener("pointercancel", this.onPointerUp);
    this.img.addEventListener("load", () => this.apply());

    this.leave = this.tab ? followWindow(this.tab, (win) => this.showIn(win)) : this.showIn(windowOf(note));
    this.render();
  }

  /** Put it on screen in `win`, over the whole window, with the keyboard. Returns what stops listening there. */
  private showIn(win: Window): () => void {
    const doc = win.document;
    if (doc !== this.doc) this.changeWindow(doc);
    doc.addEventListener("keydown", this.onKey, true);
    win.addEventListener("resize", this.onResize);
    doc.body.appendChild(this.root);
    this.root.focus({ preventScroll: true });
    return () => {
      doc.removeEventListener("keydown", this.onKey, true);
      win.removeEventListener("resize", this.onResize);
    };
  }

  /** What was going on in the window left ends there: a tooltip, a drag, and the focus and scrolling to go back to. */
  private changeWindow(doc: Document): void {
    hoverEnds(this.root);
    this.pointers.clear();
    this.dragStart = this.pinch = null;
    this.doc = doc;
    if (this.previousFocus?.ownerDocument !== doc) this.previousFocus = doc.activeElement;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.leave();
    hoverEnds(this.root);
    this.root.remove();
    this.restoreFocus();
    // Focus done with preventScroll, but the editor can still move (opening re-measured it): put it back.
    restoreScroll(this.scrollMarks);
    this.onClose();
  }

  /**
   * Give focus back to where it was. In the editor, a click on a picture leaves focus on the block's
   * wrapper (Obsidian's callout embed) rather than the text, so typing would go nowhere: focus the
   * editor's text instead, which keeps its cursor where it was.
   */
  private restoreFocus(): void {
    // Opened by a click in the editor: the cursor was moved beside the block, so focus that editor's text.
    if (this.returnFocus?.isConnected) { this.returnFocus.focus({ preventScroll: true }); return; }
    const prev = this.previousFocus as HTMLElement | null;
    const text = prev?.closest?.(EDITOR)?.querySelector<HTMLElement>(".cm-content");
    (text && prev !== text ? text : prev)?.focus?.({ preventScroll: true });
  }

  // --- navigation -------------------------------------------------------------------------

  private step(dir: 1 | -1): void {
    const j = stepIndex(this.i, dir, this.entries.length);
    if (j === null) return;
    this.i = j;
    this.render();
  }

  private render(): void {
    const entry = this.entries[this.i];
    this.scale = 1;
    this.t = { x: 0, y: 0 };
    this.img.src = entry.src;
    this.img.alt = entry.name;
    this.img.classList.toggle("patchwork-invert", !!entry.invert);
    this.apply();
    const n = this.entries.length;
    this.prevBtn.hidden = n < 2 || this.i === 0;
    this.nextBtn.hidden = n < 2 || this.i === n - 1;
    this.counter.textContent = n > 1 ? `${this.i + 1} / ${n}` : "";
    this.captionText.textContent = entry.caption ?? "";
    this.captionEl.hidden = !entry.caption;
    // Warm the cache for the neighbours so stepping feels instant.
    for (const j of [this.i - 1, this.i + 1]) {
      if (j >= 0 && j < n) { const pre = new Image(); pre.src = this.entries[j].src; }
    }
  }

  // --- zoom and pan -----------------------------------------------------------------------

  private viewSize() { return { w: this.stage.clientWidth, h: this.stage.clientHeight }; }

  private apply(): void {
    this.t = clampPan(this.t, this.scale, { w: this.img.offsetWidth, h: this.img.offsetHeight }, this.viewSize());
    this.img.style.transform = `translate(${this.t.x}px, ${this.t.y}px) scale(${this.scale})`;
    this.root.classList.toggle("is-zoomed", this.scale > 1);
    this.placeCaption();
  }

  /** Put the caption on the bottom edge of the picture as fitted to the screen (zoom hides it). */
  private placeCaption(): void {
    if (this.scale > 1) return;
    const box = captionBox({ w: this.img.offsetWidth, h: this.img.offsetHeight }, this.viewSize());
    const st = this.captionEl.style;
    st.left = `${box.left}px`;
    st.width = `${box.width}px`;
    st.bottom = `${box.bottom}px`;
    st.maxHeight = `${box.maxHeight}px`;
    st.setProperty("--patchwork-caption-inset", `${box.inset}px`);
  }

  private onResize = () => this.apply();

  /** Pointer position relative to the viewport centre. */
  private fromCentre(clientX: number, clientY: number): Point {
    const r = this.stage.getBoundingClientRect();
    return { x: clientX - (r.left + r.width / 2), y: clientY - (r.top + r.height / 2) };
  }

  private zoomTo(s2: number, p: Point): void {
    const s = clamp(s2, MIN_SCALE, MAX_SCALE);
    this.t = s === MIN_SCALE ? { x: 0, y: 0 } : zoomAt(this.t, this.scale, s, p);
    this.scale = s;
    this.apply();
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoomTo(scaleFromWheel(this.scale, e.deltaY, e.ctrlKey), this.fromCentre(e.clientX, e.clientY));
  };

  /** Zoom in to 2.5x about a point, or back out to fit. */
  private toggleZoom(x: number, y: number): void {
    this.zoomTo(this.scale > 1 ? 1 : 2.5, this.fromCentre(x, y));
  }

  /**
   * A mouse double-click on the picture. Touch and pen zoom by a double-tap instead (onPointerUp), as their
   * double-click is unreliable. The stage captures the pointer, so a click's target is the stage, not the
   * picture: where the press began says whether it was on the picture.
   */
  private onDoubleClick = (e: MouseEvent) => {
    if (!this.pressedImage || this.touchTapped) return;
    this.toggleZoom(e.clientX, e.clientY);
  };

  /** Whether the last tap came from touch or pen, whose own double-click would toggle the zoom a second time. */
  private touchTapped = false;
  /** Whether the last press began on the picture. */
  private pressedImage = false;

  // --- pointer gestures (mouse, touch and pen) -------------------------------------------

  private onPointerDown = (e: PointerEvent) => {
    // Only the main button (or a touch or pen contact) pans, zooms or swipes.
    if (e.button !== 0) return;
    this.touchTapped = e.pointerType !== "mouse";
    this.stage.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.moved = false;
    if (this.pointers.size === 1) {
      this.dragStart = { p: { x: e.clientX, y: e.clientY }, t: { ...this.t }, time: Date.now(), onImage: e.target === this.img };
    } else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { dist: distance(a, b), scale: this.scale, mid: midpoint(a, b), t: { ...this.t } };
      this.dragStart = null;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const next = pinchTo(this.pinch, a, b, this.fromCentre(this.pinch.mid.x, this.pinch.mid.y));
      this.t = next.t;
      this.scale = next.scale;
      this.moved = true;
      this.apply();
    } else if (this.dragStart) {
      const dx = e.clientX - this.dragStart.p.x, dy = e.clientY - this.dragStart.p.y;
      if (Math.hypot(dx, dy) > 6) this.moved = true;
      if (this.scale > 1) {
        this.t = { x: this.dragStart.t.x + dx, y: this.dragStart.t.y + dy };
        this.apply();
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const start = this.dragStart;
    const wasPinch = this.pinch !== null;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.pointers.size === 0) {
      this.dragStart = null;
      if (start && !wasPinch && e.type === "pointerup") {
        const swipe = classifySwipe(e.clientX - start.p.x, e.clientY - start.p.y, Date.now() - start.time, this.scale);
        if (swipe === "next") this.step(1);
        else if (swipe === "prev") this.step(-1);
        else if (swipe === "close") this.close();
        else if (!this.moved && start.onImage && e.pointerType !== "mouse") this.tapped({ time: Date.now(), p: { x: e.clientX, y: e.clientY } });
      }
    } else if (this.pointers.size === 1) {
      // Back to one finger after a pinch: continue panning from here.
      const [p] = [...this.pointers.values()];
      this.dragStart = { p, t: { ...this.t }, time: Date.now(), onImage: false };
    }
  };

  /** A touch or pen tap on the picture: the second of a double-tap toggles the zoom. */
  private tapped(tap: Tap): void {
    if (isDoubleTap(this.lastTap, tap)) {
      this.lastTap = null;
      this.toggleZoom(tap.p.x, tap.p.y);
    } else {
      this.lastTap = tap;
    }
  }

  private onBackgroundClick = (e: MouseEvent) => {
    if (this.moved) { this.moved = false; return; } // end of a drag, not a tap
    if (this.pressedImage) return; // a click on the picture, sent to the stage by its pointer capture
    if (e.target === this.root || e.target === this.stage) this.close();
  };

  // --- keyboard ---------------------------------------------------------------------------

  /** The viewer is modal: Tab and Shift+Tab cycle through its buttons and never reach the note behind. */
  private keepFocusInside(e: KeyboardEvent): void {
    const stops = [this.root, ...Array.from(this.root.querySelectorAll<HTMLElement>("button")).filter((b) => !b.hidden)];
    const next = tabTarget(stops.indexOf(this.doc.activeElement as HTMLElement), stops.length, e.shiftKey);
    e.preventDefault();
    e.stopPropagation();
    stops[next].focus({ preventScroll: true });
  }

  private onKey = (e: KeyboardEvent) => {
    const centre = { x: 0, y: 0 };
    switch (e.key) {
      case "Tab": this.keepFocusInside(e); return;
      case "Escape": this.close(); break;
      case "ArrowLeft": this.step(-1); break;
      case "ArrowRight": this.step(1); break;
      case "+": case "=": this.zoomTo(this.scale * 1.5, centre); break;
      case "-": case "_": this.zoomTo(this.scale / 1.5, centre); break;
      case "0": this.zoomTo(1, centre); break;
      default: return; // let other keys through
    }
    e.preventDefault();
    e.stopPropagation();
  };
}
