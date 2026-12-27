// Live Preview: drag a picture by its grip to another place in the note (PAT-150, PAT-151). A single
// picture's grip is the first button in its hover bar; a gallery picture's sits in its top-right corner.
// While dragging, a line shows where the picture will land: across the note between blocks, or upright
// in a gap of a gallery under the pointer, or upright at the nearer edge of a single picture under the
// pointer, which a drop makes a gallery of the two (PAT-184). Over a collage with room for one more, the whole collage is
// outlined, and a drop opens the collage's editor on a draft with the picture added (PAT-156). A faded copy follows the pointer, the picture stays dimmed
// in place, and the note scrolls near its top and bottom edges. Escape cancels. The drop is one undo
// step of plain markdown: only the picture's embed moves (`dropTargets` and `dropPicture` in
// src/core/drop.ts). Pointer events cover mouse, pen and touch; the grip sets touch-action: none so
// a touch drag is not taken as a scroll (touch is checked in PAT-152).
import { setIcon } from "obsidian";
import { EditorView } from "@codemirror/view";
import { collageDropTargets, dropPicture, dropTargets, type CollageTarget, type DropTarget } from "../core/drop";
import { pictureInBlock, type Galleries, type PictureRef } from "../core/noteLines";
import { textChange } from "../core/textChange";
import { gapMarks as gapPlaces } from "../core/arrange";
import { startGesture } from "../ui/dragGesture";
import { docLines } from "./docLines";
import { COLLAGE_CALLOUT, IMAGE_EMBED } from "../gallery/embeds";
import { collageDrops } from "../ui/editBridge";
import { windowOf } from "../dom";

/** Distance from the scroller's top or bottom edge where auto-scroll starts, and its top speed. */
const EDGE = 56;
const MAX_SPEED = 20; // px per frame at the very edge
/** The pointer must move this far before a press becomes a drag, so a click on the grip does nothing. */
const THRESHOLD = 4;
/** How far outside its picture a gap marker at the end or start of a row sits. */
const GAP_OUTSET = 3;
/** How far outside a gallery the pointer may be and still aim at its gaps. */
const GALLERY_REACH = 8;
/**
 * The top and bottom bands of a single picture, as a share of its height (at most PICTURE_BAND_MAX px),
 * where the pointer still aims at the line between blocks above or below rather than at the picture.
 */
const PICTURE_BAND = 0.2;
const PICTURE_BAND_MAX = 24;
const LABEL = "Drag to move";
/** Shown on a collage the picture would be added to. */
const COLLAGE_LABEL = "Drop to add to the collage";

/** What a drag needs to know about the picture, read when the drag starts. */
interface Dragged {
  view: EditorView;
  at: PictureRef;
  galleries: Galleries;
  /** The element dimmed while dragging, whose picture the faded copy shows. */
  shown: HTMLElement;
  /** The element showing the picture now, if the editor has drawn it anew since the drag started. */
  refind?: () => HTMLElement | null;
}

type Source = () => { view: EditorView; at: PictureRef; galleries: Galleries } | null;
const sources = new WeakMap<HTMLElement, Source>();

/** A grip element: named by aria-label, which Obsidian shows as a tooltip, like the buttons beside it. */
function makeGrip(parent: HTMLElement, cls: string, onPress: (e: PointerEvent, grip: HTMLElement) => void): HTMLElement {
  const grip = parent.createDiv({ cls: `${cls} patchwork-drag-grip`, attr: { "aria-label": LABEL } });
  setIcon(grip, "move");
  // mousedown, not only pointerdown: stop the editor moving its cursor or selecting the picture, and a
  // click from opening the lightbox.
  grip.addEventListener("mousedown", (e) => { e.preventDefault(); e.stopPropagation(); });
  grip.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); });
  grip.addEventListener("pointerdown", (e) => { if (e.button === 0) onPress(e, grip); });
  return grip;
}

/**
 * Show the drag grip in a single picture's hover bar (`embed` is Obsidian's `.image-embed`), as its
 * first button. `source` says, when a drag starts, which picture it is and where; it returns null when
 * the picture can no longer be dragged.
 */
export function setDragGrip(embed: HTMLElement, source: Source): void {
  sources.set(embed, source);
  const bar = embed.querySelector<HTMLElement>(":scope > .embed-actions");
  if (!bar) return;
  const had = bar.querySelector<HTMLElement>(":scope > .patchwork-drag-grip");
  if (had) {
    // Always the first button, even if another was put in front of it since.
    if (bar.firstElementChild !== had) bar.prepend(had);
    return;
  }
  const grip = makeGrip(bar, "embed-action", (e, g) => {
    const s = sources.get(embed)?.();
    if (s) press(e, g, { ...s, shown: embed, refind: () => drawnEmbed(s.view, s.at) });
  });
  bar.prepend(grip);
}

/** Take the grip off a single picture. */
export function removeDragGrip(embed: HTMLElement): void {
  embed.querySelector(":scope > .embed-actions > .patchwork-drag-grip")?.remove();
  sources.delete(embed);
}

/**
 * Give a gallery picture its grip, in the top-right corner of its cell, shown on hover. `index` is the
 * picture's place in the gallery and `wrap` the gallery's element in the editor. `galleries` is asked
 * when a drag starts: the grip can outlive a change of the settings it reads.
 */
export function addCellGrip(cell: HTMLElement, wrap: HTMLElement, index: number, view: EditorView, galleries: () => Galleries): void {
  makeGrip(cell, "patchwork-cell-grip", (e, grip) => {
    let pos: number;
    try { pos = view.posAtDOM(wrap); } catch { return; }
    const lines = docLines(view.state.doc);
    const start = view.state.doc.lineAt(pos).number - 1;
    const at = pictureInBlock(lines, start, lines.length - 1, index);
    if (at) press(e, grip, { view, at, galleries: galleries(), shown: cell });
  });
}

/** Obsidian's element for a single picture, found again from its line; null while it is not drawn. */
function drawnEmbed(view: EditorView, at: PictureRef): HTMLElement | null {
  const line = view.state.doc.line(at.line + 1);
  for (const el of Array.from(view.contentDOM.querySelectorAll<HTMLElement>(IMAGE_EMBED))) {
    try {
      const pos = view.posAtDOM(el);
      if (pos >= line.from && pos <= line.to) return el;
    } catch { /* not in the note's text */ }
  }
  return null;
}

/** A place on screen to show a drop target: a line across the note, or upright in a gallery gap. */
interface Mark { target: DropTarget; x: number; y: number; length: number; upright: boolean }

/** The pointer went down on a grip: follow it, and start dragging once it has moved a little. */
function press(e: PointerEvent, grip: HTMLElement, d: Dragged): void {
  e.preventDefault();
  e.stopPropagation();
  const { view, at, galleries } = d;
  const lines = docLines(view.state.doc);
  const before = view.state.doc;
  const targets = dropTargets(lines, at, galleries);
  const drops = collageDrops();
  const collages = drops ? collageDropTargets(lines, at, galleries, drops.maxCount()) : [];
  if (!targets.length && !collages.length) return;
  const lineTargets = targets.filter((t) => t.kind === "line");
  const gapTargets = targets.filter((t): t is Extract<DropTarget, { kind: "gap" }> => t.kind === "gap");
  const pictureTargets = targets.filter((t): t is Extract<DropTarget, { kind: "picture" }> => t.kind === "picture");
  const doc = view.dom.ownerDocument;
  const win = windowOf(doc);

  let x = e.clientX, y = e.clientY, raf = 0, target: DropTarget | null = null, dropY = y;
  /** The collage under the pointer that the picture would be added to, and its element. */
  let collage: { target: CollageTarget; el: HTMLElement } | null = null;
  let line: HTMLElement | null = null;
  let shown = d.shown;
  const dragging = () => line !== null;

  /** Dim the picture in place, again if CodeMirror has drawn it anew (scrolled out of view and back). */
  const dim = () => {
    if (!shown.isConnected) shown = d.refind?.() ?? shown;
    shown.addClass("patchwork-dragging");
  };

  const begin = (): HTMLElement => {
    // No tooltip during the drag: Obsidian shows one from aria-label, and it would stay up.
    grip.removeAttribute("aria-label");
    doc.body.querySelectorAll(".tooltip").forEach((t) => t.remove());
    const ghost = doc.body.createDiv({ cls: "patchwork-drag-ghost" });
    const img = d.shown.querySelector("img");
    if (img) ghost.createEl("img", { attr: { src: img.currentSrc || img.src, alt: "" } });
    line = doc.body.createDiv({ cls: "patchwork-drop-line" });
    dim();
    // Once dragging, the pointer is captured by the editor's own element: scrolling the picture out of
    // view lets CodeMirror remove the picture's element, grip included, and events captured by a removed
    // element no longer arrive.
    gesture.capture(view.dom);
    grip.addClass("is-dragging");
    return ghost;
  };

  /** The gallery gaps around the pointer, if it is over a drawn gallery that takes the picture. */
  const gapMarks = (): Mark[] => {
    if (!gapTargets.length) return [];
    for (const wrap of Array.from(view.contentDOM.querySelectorAll<HTMLElement>(".patchwork-gallery"))) {
      const r = wrap.getBoundingClientRect();
      if (x < r.left - GALLERY_REACH || x > r.right + GALLERY_REACH || y < r.top - GALLERY_REACH || y > r.bottom + GALLERY_REACH) continue;
      let start: number;
      try { start = view.state.doc.lineAt(view.posAtDOM(wrap)).number - 1; } catch { continue; }
      const cells = Array.from(wrap.querySelectorAll<HTMLElement>(".patchwork-cell")).map((c) => c.getBoundingClientRect());
      // At the end of a row and the start of the next, both places mean the same gap.
      return gapTargets
        .filter((t) => t.line === start)
        .flatMap((t) => gapPlaces(cells, t.gap, GAP_OUTSET).map((m) => ({ target: t, x: m.x, y: m.top, length: m.height, upright: true })));
    }
    return [];
  };

  /**
   * The single picture under the pointer, if the dragged one can be dropped on it: a mark upright at its
   * nearer edge, before it over its left half and after it over its right half. Near its top and bottom
   * the pointer aims at the lines between blocks instead.
   */
  const pictureMark = (): Mark | null => {
    if (!pictureTargets.length) return null;
    const doc = view.state.doc;
    for (const el of Array.from(view.contentDOM.querySelectorAll<HTMLElement>(IMAGE_EMBED))) {
      const r = (el.querySelector("img") ?? el).getBoundingClientRect();
      const band = Math.min(PICTURE_BAND_MAX, r.height * PICTURE_BAND);
      if (x < r.left || x > r.right || y < r.top + band || y > r.bottom - band) continue;
      let start: number;
      try { start = doc.lineAt(view.posAtDOM(el)).number - 1; } catch { continue; }
      const after = x > r.left + r.width / 2;
      const t = pictureTargets.find((p) => p.line === start && p.after === after);
      if (!t) return null;
      return { target: t, x: after ? r.right + GAP_OUTSET : r.left - GAP_OUTSET, y: r.top, length: r.height, upright: true };
    }
    return null;
  };

  /** The collage under the pointer, if the picture can be added to it. */
  const collageAt = (): { target: CollageTarget; el: HTMLElement } | null => {
    if (!collages.length) return null;
    for (const el of Array.from(view.contentDOM.querySelectorAll<HTMLElement>(COLLAGE_CALLOUT))) {
      const r = el.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      let start: number;
      try { start = view.state.doc.lineAt(view.posAtDOM(el)).number - 1; } catch { continue; }
      const t = collages.find((c) => c.startLine === start);
      return t ? { target: t, el } : null;
    }
    return null;
  };

  const outline = (next: { target: CollageTarget; el: HTMLElement } | null) => {
    if (collage?.el === next?.el) return;
    collage?.el.removeClass("patchwork-drop-collage");
    collage?.el.removeAttribute("data-patchwork-drop-label");
    collage = next;
    if (!collage) return;
    collage.el.addClass("patchwork-drop-collage");
    collage.el.setAttribute("data-patchwork-drop-label", COLLAGE_LABEL);
  };

  /**
   * The target nearest the pointer: the collage under it, if the picture can be added to it; the single
   * picture under it, to make a gallery of the two; a gallery gap when over a gallery; else the nearest
   * line between blocks.
   */
  const place = () => {
    if (!line) return;
    // The note changed under the drag (a sync, another pane): its places no longer match. Cancel.
    if (view.state.doc !== before) { gesture.cancel(); return; }
    dim();
    outline(collageAt());
    if (collage) {
      target = null;
      line.removeClass("is-shown");
      return;
    }
    let best: Mark | null = pictureMark();
    let bestDistance = best ? 0 : Infinity;
    if (!best) for (const m of gapMarks()) {
      const dy = y < m.y ? m.y - y : y > m.y + m.length ? y - (m.y + m.length) : 0;
      const dist = Math.hypot(x - m.x, dy);
      if (dist < bestDistance) { best = m; bestDistance = dist; }
    }
    if (!best) {
      const top = view.documentTop;
      const content = view.contentDOM.getBoundingClientRect();
      for (const t of lineTargets) {
        const sy = slotY(view, lines, t.line) + top;
        if (Math.abs(sy - y) < bestDistance) { best = { target: t, x: content.left, y: sy, length: content.width, upright: false }; bestDistance = Math.abs(sy - y); }
      }
    }
    target = best?.target ?? null;
    if (best) dropY = best.y;
    const scroller = view.scrollDOM.getBoundingClientRect();
    const shownNow = !!best && best.y + (best.upright ? best.length : 0) >= scroller.top && best.y <= scroller.bottom;
    line.toggleClass("is-shown", shownNow);
    line.toggleClass("is-upright", !!best?.upright);
    if (best) {
      line.setCssProps(best.upright
        ? { "--patchwork-drop-top": `${best.y}px`, "--patchwork-drop-left": `${best.x - 1.5}px`, "--patchwork-drop-width": "3px", "--patchwork-drop-height": `${best.length}px` }
        : { "--patchwork-drop-top": `${best.y - 1.5}px`, "--patchwork-drop-left": `${best.x}px`, "--patchwork-drop-width": `${best.length}px`, "--patchwork-drop-height": "3px" });
    }
  };

  const tick = () => {
    raf = 0;
    if (!dragging()) return;
    const r = view.scrollDOM.getBoundingClientRect();
    let dy = 0;
    if (y < r.top + EDGE) dy = -MAX_SPEED * Math.min(1, (r.top + EDGE - y) / EDGE);
    else if (y > r.bottom - EDGE) dy = MAX_SPEED * Math.min(1, (y - (r.bottom - EDGE)) / EDGE);
    if (dy) {
      view.scrollDOM.scrollTop += dy;
      raf = win.requestAnimationFrame(tick);
    }
    place();
  };

  const finish = (drop: boolean) => {
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
    const was = dragging();
    const onto = collage?.target ?? null;
    outline(null);
    line?.remove();
    line = null;
    d.shown.removeClass("patchwork-dragging");
    shown.removeClass("patchwork-dragging");
    grip.removeClass("is-dragging");
    grip.setAttribute("aria-label", LABEL);
    // Only if the note is as it was when the drag started; otherwise the change could land elsewhere.
    if (!drop || !was || view.state.doc !== before) return;
    if (onto) { drops?.open({ view, at, galleries, collage: onto }); return; }
    if (target === null) return;
    const moved = dropPicture(lines, at, galleries, target);
    const change = moved && textChange(lines.join("\n"), moved.lines.join("\n"));
    if (!moved || !change) return;
    // One change, one undo step. The cursor goes to the start of the picture's line, as Move up/down
    // puts it, and the editor takes focus so Undo works at once.
    // The picture is kept where it was dropped on screen: taking a tall picture out above it would
    // otherwise move the note up under the pointer.
    const anchor = moved.lines.slice(0, moved.line).reduce((n, l) => n + l.length + 1, 0);
    const offset = Math.max(0, dropY - view.scrollDOM.getBoundingClientRect().top - 24);
    view.dispatch({ changes: change, selection: { anchor }, userEvent: "move.drop", effects: EditorView.scrollIntoView(anchor, { y: "start", yMargin: offset }) });
    view.focus();
  };

  const gesture = startGesture({
    press: e,
    captor: grip,
    threshold: THRESHOLD,
    escape: true,
    previewOffset: 12,
    onStart: begin,
    onMove: (px, py) => {
      x = px; y = py;
      if (!raf) raf = win.requestAnimationFrame(tick);
    },
    onEnd: (how) => finish(how === "drop"),
  });
}

/**
 * Where the drop line for a line target goes, from the top of the document: halfway across the gap
 * between the block before it and the line it goes before, or just below the last block for the end.
 */
function slotY(view: EditorView, lines: readonly string[], slot: number): number {
  const doc = view.state.doc;
  let prev = slot - 1;
  while (prev >= 0 && lines[prev].trim() === "") prev--;
  const above = prev >= 0 ? view.lineBlockAt(doc.line(prev + 1).from).bottom : null;
  if (slot >= doc.lines || slot >= lines.length) return (above ?? 0) + 6;
  const below = view.lineBlockAt(doc.line(slot + 1).from).top;
  return above === null ? Math.max(0, below - 6) : (above + below) / 2;
}
