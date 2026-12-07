// Slim lightbox for images inside our galleries and collages. Plain DOM, no dependencies.
// Click or tap an image to see it alone, fit to the screen; step with arrows, swipe or the
// buttons; zoom with the wheel, pinch or double-click; Escape, the close button or a tap on
// the background closes it.
import { captionBox } from "../core/caption";
import { pictureName } from "../core/keyboard";
import { embedCaption, embedHost, notePlace } from "../gallery/embeds";
import {
  MAX_SCALE, MIN_SCALE, classifySwipe, clamp, clampPan, distance, inNoteOrder, midpoint, scaleFromWheel, stepIndex, zoomAt,
  type Point,
} from "../core/zoom";

/**
 * Elements whose images open the lightbox (and whose images form the navigation set). A collage comes
 * first: pictures past its ninth are drawn as a gallery inside it, and step with the rest of it.
 */
const COLLAGE = ".patchwork-collage-callout";
const GALLERY = ".patchwork-gallery";

/** One picture: its address, its caption if any, and a name (caption or file name) for its alt text. */
export interface LightboxEntry { src: string; caption?: string; name: string }

let open: Lightbox | null = null;
let labelCount = 0;
let enabled: () => boolean = () => true;

/** Let the plugin switch the lightbox off (setting) without removing the click handler. */
export function configureLightbox(isEnabled: () => boolean): void { enabled = isEnabled; }

function captionOf(img: HTMLImageElement): string | undefined {
  const direct = img.dataset.patchworkCaption;
  if (direct) return direct;
  // The same rule as captions in the note: never parameters, a width or a file name.
  return embedCaption(embedHost(img));
}

/** The images an image opens with (its gallery or collage) and its place among them. */
function groupOf(img: HTMLImageElement): { entries: LightboxEntry[]; index: number } | null {
  const group = img.closest(COLLAGE) ?? img.closest(GALLERY);
  if (!group || img.closest("a")) return null;
  // Collage cells are drawn band by band; each carries its place in the note.
  const imgs = inNoteOrder(Array.from(group.querySelectorAll("img")), notePlace);
  const index = imgs.indexOf(img);
  if (index < 0) return null;
  const entries = imgs.map((i) => {
    const caption = captionOf(i);
    const file = embedHost(i).getAttribute("src") ?? i.src;
    return { src: i.currentSrc || i.src, caption, name: caption ?? pictureName(null, file) };
  });
  return { entries, index };
}

/** Open the lightbox on `entries`, starting at `index` (used by the command for the block at the cursor). */
export function openLightbox(doc: Document, entries: LightboxEntry[], index: number): void {
  if (!entries.length) return;
  open?.close();
  open = new Lightbox(doc, entries, Math.min(Math.max(index, 0), entries.length - 1), () => { open = null; });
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
    openLightbox(img.ownerDocument, found.entries, found.index);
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
    openLightbox(cell.ownerDocument, found.entries, found.index);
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

  private i: number;
  private scale = 1;
  private t: Point = { x: 0, y: 0 };

  // Pointer gesture state
  private pointers = new Map<number, Point>();
  private dragStart: { p: Point; t: Point; time: number } | null = null;
  private pinch: { dist: number; scale: number; mid: Point; t: Point } | null = null;
  private moved = false;
  private lastTap = 0;

  constructor(private doc: Document, private entries: LightboxEntry[], index: number, private onClose: () => void) {
    this.i = index;
    this.previousFocus = doc.activeElement;

    const el = (tag: string, cls: string) => { const n = doc.createElement(tag); n.className = cls; return n; };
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
    this.root.addEventListener("click", this.onBackgroundClick);
    this.root.addEventListener("dblclick", this.onDoubleClick);
    this.stage.addEventListener("pointerdown", this.onPointerDown);
    this.stage.addEventListener("pointermove", this.onPointerMove);
    this.stage.addEventListener("pointerup", this.onPointerUp);
    this.stage.addEventListener("pointercancel", this.onPointerUp);
    doc.addEventListener("keydown", this.onKey, true);
    this.img.addEventListener("load", () => this.apply());
    doc.defaultView?.addEventListener("resize", this.onResize);

    doc.body.appendChild(this.root);
    this.root.focus({ preventScroll: true });
    this.render();
  }

  close(): void {
    if (!this.root.isConnected) return;
    this.doc.removeEventListener("keydown", this.onKey, true);
    this.doc.defaultView?.removeEventListener("resize", this.onResize);
    this.leaveHover();
    this.root.remove();
    this.restoreFocus();
    this.onClose();
  }

  /**
   * Give focus back to where it was. In the editor, a click on a picture leaves focus on the block's
   * wrapper (Obsidian's callout embed) rather than the text, so typing would go nowhere: focus the
   * editor's text instead, which keeps its cursor where it was.
   */
  private restoreFocus(): void {
    const prev = this.previousFocus as HTMLElement | null;
    const text = prev?.closest?.(".cm-editor")?.querySelector<HTMLElement>(".cm-content");
    (text && prev !== text ? text : prev)?.focus?.({ preventScroll: true });
  }

  /**
   * A removed element gets no pointerout, so a tooltip Obsidian is showing for a button under the
   * pointer (Close, say, when Escape closes the viewer) would stay on screen. Say the pointer left.
   */
  private leaveHover(): void {
    const hovered = this.root.querySelectorAll(":hover");
    const under = hovered[hovered.length - 1];
    const Pointer = this.doc.defaultView?.PointerEvent;
    if (!under || !Pointer) return;
    under.dispatchEvent(new Pointer("pointerout", { bubbles: true, pointerType: "mouse", isPrimary: true }));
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

  private onDoubleClick = (e: MouseEvent) => {
    if ((e.target as Element).tagName !== "IMG") return;
    this.zoomTo(this.scale > 1 ? 1 : 2.5, this.fromCentre(e.clientX, e.clientY));
  };

  // --- pointer gestures (mouse, touch and pen) -------------------------------------------

  private onPointerDown = (e: PointerEvent) => {
    this.stage.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.moved = false;
    if (this.pointers.size === 1) {
      this.dragStart = { p: { x: e.clientX, y: e.clientY }, t: { ...this.t }, time: Date.now() };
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
      const s2 = clamp(this.pinch.scale * (distance(a, b) / this.pinch.dist), MIN_SCALE, MAX_SCALE);
      const mid = this.fromCentre(this.pinch.mid.x, this.pinch.mid.y);
      const t1 = zoomAt(this.pinch.t, this.pinch.scale, s2, mid);
      const now = midpoint(a, b); // follow the fingers as they move
      this.t = s2 === MIN_SCALE ? { x: 0, y: 0 } : { x: t1.x + (now.x - this.pinch.mid.x), y: t1.y + (now.y - this.pinch.mid.y) };
      this.scale = s2;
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
      }
    } else if (this.pointers.size === 1) {
      // Back to one finger after a pinch: continue panning from here.
      const [p] = [...this.pointers.values()];
      this.dragStart = { p, t: { ...this.t }, time: Date.now() };
    }
  };

  private onBackgroundClick = (e: MouseEvent) => {
    if (this.moved) { this.moved = false; return; } // end of a drag, not a tap
    if (e.target === this.root || e.target === this.stage) this.close();
  };

  // --- keyboard ---------------------------------------------------------------------------

  /** The viewer is modal: Tab and Shift+Tab cycle through its buttons and never reach the note behind. */
  private keepFocusInside(e: KeyboardEvent): void {
    const stops = [this.root, ...Array.from(this.root.querySelectorAll<HTMLElement>("button")).filter((b) => !b.hidden)];
    const at = stops.indexOf(this.doc.activeElement as HTMLElement);
    const next = e.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at < 0 || at === stops.length - 1 ? 0 : at + 1);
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
