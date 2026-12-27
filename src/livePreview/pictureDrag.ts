// Live Preview: drag a picture by its grip to another place in the note (PAT-150, PAT-151). A single
// picture's grip is the first button in its hover bar; a gallery picture's sits in its top-right corner.
// While dragging, a line shows where the picture will land: across the note between blocks, upright in a
// gap of a gallery, or upright at the edge of a single picture, which a drop makes a gallery of the two
// (PAT-184). Over a collage with room for one more, the whole collage is outlined, and a drop opens the
// collage's editor on a draft with the picture added (PAT-156). This file measures what is drawn, paints
// the answer and applies the drop; which place the pointer means and how fast the note scrolls is decided
// in src/core/dropAim.ts (PAT-229). A faded copy follows the pointer and the picture stays dimmed in place.
// Escape cancels. The drop is one undo step of plain markdown: only the picture's embed moves
// (`dropTargets` and `dropPicture` in src/core/drop.ts). Pointer events cover mouse, pen and touch; the
// grip sets touch-action: none so a touch drag is not taken as a scroll (touch is checked in PAT-152).
import { setIcon } from "obsidian";
import { EditorView } from "@codemirror/view";
import { collageDropTargets, dropPicture, dropTargets } from "../core/drop";
import { aimDrop, edgeScroll, markInView, slotLines, type DrawnBox, type DrawnNote, type DropAim } from "../core/dropAim";
import { pictureInBlock, type Galleries, type PictureRef } from "../core/noteLines";
import { PICTURE_DROP, textChange } from "../core/textChange";
import { startGesture } from "../ui/dragGesture";
import { docIndex, docLines } from "./docLines";
import { COLLAGE_CALLOUT, EMBED_BAR, IMAGE_EMBED } from "../gallery/embeds";
import { collageDrops } from "../ui/editBridge";
import { windowOf } from "../dom";

/** The pointer must move this far before a press becomes a drag, so a click on the grip does nothing. */
const THRESHOLD = 4;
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
  const bar = embed.querySelector<HTMLElement>(`:scope > ${EMBED_BAR}`);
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
  embed.querySelector(`:scope > ${EMBED_BAR} > .patchwork-drag-grip`)?.remove();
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

/** Something drawn in the note, with its element. */
interface DrawnElement extends DrawnBox { el: HTMLElement }

/** Everything drawn in the note that matches `selector`, with the line it starts on and its box on screen (that of `boxOf`). */
function drawn(view: EditorView, selector: string, boxOf = (el: HTMLElement): Element => el): DrawnElement[] {
  return Array.from(view.contentDOM.querySelectorAll<HTMLElement>(selector)).flatMap((el) => {
    let line: number;
    try { line = view.state.doc.lineAt(view.posAtDOM(el)).number - 1; } catch { return []; /* not in the note's text */ }
    return [{ el, line, box: boxOf(el).getBoundingClientRect() }];
  });
}

/** The pointer went down on a grip: follow it, and start dragging once it has moved a little. */
function press(e: PointerEvent, grip: HTMLElement, d: Dragged): void {
  e.preventDefault();
  e.stopPropagation();
  const { view, at, galleries } = d;
  const before = view.state.doc;
  const note = docIndex(before);
  const { lines } = note;
  const targets = dropTargets(note, at, galleries);
  const drops = collageDrops();
  const collages = drops ? collageDropTargets(note, at, galleries, drops.maxCount()) : [];
  if (!targets.length && !collages.length) return;
  // The lines beside each line target are the same for the whole drag; where they are on screen is not.
  const slots = targets.filter((t) => t.kind === "line").map((target) => ({ target, ...slotLines(lines, target.line) }));
  const doc = view.dom.ownerDocument;
  const win = windowOf(doc);

  let x = e.clientX, y = e.clientY, raf = 0;
  /** What the pointer means now; null before the first frame of the drag, or with nowhere to drop. */
  let aim: DropAim | null = null;
  /** The element of the collage the picture would be added to. */
  let outlined: HTMLElement | null = null;
  let line: HTMLElement | null = null;
  let shown = d.shown;
  const dragging = () => line !== null;

  /** Dim the picture in place, again if CodeMirror has drawn it anew (scrolled out of view and back). */
  const dim = () => {
    if (!shown.isConnected) shown = d.refind?.() ?? shown;
    shown.addClass("patchwork-dragging");
  };

  const begin = (): HTMLElement => {
    // No tooltip during the drag: Obsidian shows one from aria-label, and it would stay up. Taken off at once,
    // where telling Obsidian the pointer left, as the lightbox does on closing, would leave it a moment longer.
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

  /** What is drawn of the note, measured now. The collages keep their elements, to outline one. */
  const measure = (): Omit<DrawnNote, "collages"> & { collages: DrawnElement[] } => {
    const edges = (line: number) => view.lineBlockAt(before.line(line + 1).from);
    const { left, width } = view.contentDOM.getBoundingClientRect();
    return {
      collages: drawn(view, COLLAGE_CALLOUT),
      pictures: drawn(view, IMAGE_EMBED, (el) => el.querySelector("img") ?? el),
      galleries: drawn(view, ".patchwork-gallery").map((g) => ({
        ...g, cells: Array.from(g.el.querySelectorAll(".patchwork-cell")).map((c) => c.getBoundingClientRect()),
      })),
      slots: slots.map((s) => ({
        target: s.target, above: s.above === null ? null : edges(s.above).bottom, below: s.below === null ? null : edges(s.below).top,
      })),
      documentTop: view.documentTop,
      column: { left, width },
    };
  };

  const outline = (el: HTMLElement | null) => {
    if (outlined === el) return;
    outlined?.removeClass("patchwork-drop-collage");
    outlined?.removeAttribute("data-patchwork-drop-label");
    outlined = el;
    el?.addClass("patchwork-drop-collage");
    el?.setAttribute("data-patchwork-drop-label", COLLAGE_LABEL);
  };

  /** Show where a drop would put the picture now: the collage outlined, or the line at its place. */
  const place = () => {
    if (!line) return;
    // The note changed under the drag (a sync, another pane): its places no longer match. Cancel.
    if (view.state.doc !== before) { gesture.cancel(); return; }
    dim();
    const page = measure();
    aim = aimDrop({ x, y }, { targets, collages }, page);
    const onto = aim?.kind === "collage" ? aim.collage.startLine : null;
    outline(page.collages.find((c) => c.line === onto)?.el ?? null);
    const mark = aim?.kind === "place" ? aim.mark : null;
    line.toggleClass("is-shown", mark !== null && markInView(mark, view.scrollDOM.getBoundingClientRect()));
    if (!mark) return;
    line.toggleClass("is-upright", mark.upright);
    line.setCssProps(mark.upright
      ? { "--patchwork-drop-top": `${mark.y}px`, "--patchwork-drop-left": `${mark.x - 1.5}px`, "--patchwork-drop-width": "3px", "--patchwork-drop-height": `${mark.length}px` }
      : { "--patchwork-drop-top": `${mark.y - 1.5}px`, "--patchwork-drop-left": `${mark.x}px`, "--patchwork-drop-width": `${mark.length}px`, "--patchwork-drop-height": "3px" });
  };

  const tick = () => {
    raf = 0;
    if (!dragging()) return;
    const dy = edgeScroll(y, view.scrollDOM.getBoundingClientRect());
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
    outline(null);
    line?.remove();
    line = null;
    d.shown.removeClass("patchwork-dragging");
    shown.removeClass("patchwork-dragging");
    grip.removeClass("is-dragging");
    grip.setAttribute("aria-label", LABEL);
    // Only if the note is as it was when the drag started; otherwise the change could land elsewhere.
    if (!drop || !was || !aim || view.state.doc !== before) return;
    if (aim.kind === "collage") { drops?.open({ view, at, galleries, collage: aim.collage }); return; }
    const moved = dropPicture(note, at, galleries, aim.target);
    const change = moved && textChange(lines.join("\n"), moved.lines.join("\n"));
    if (!moved || !change) return;
    // One change, one undo step. The cursor goes to the start of the picture's line, as Move up/down
    // puts it, and the editor takes focus so Undo works at once.
    // The picture is kept where it was dropped on screen: taking a tall picture out above it would
    // otherwise move the note up under the pointer.
    const anchor = moved.lines.slice(0, moved.line).reduce((n, l) => n + l.length + 1, 0);
    const offset = Math.max(0, aim.mark.y - view.scrollDOM.getBoundingClientRect().top - 24);
    view.dispatch({ changes: change, selection: { anchor }, userEvent: PICTURE_DROP, effects: EditorView.scrollIntoView(anchor, { y: "start", yMargin: offset }) });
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
