// Live Preview: drag a single picture by a grip in its hover bar to another place in the note (PAT-150).
// While dragging, a line shows the gap between blocks where the picture will land, a faded copy follows
// the pointer, the picture stays dimmed in place, and the note scrolls near its top and bottom edges.
// Escape cancels. The drop is one undo step of plain markdown: only the picture's line moves
// (`dropSlots` and `dropPicture` in src/core/regroup.ts). Pointer events cover mouse, pen and touch; the
// grip sets touch-action: none so a touch drag is not taken as a scroll (touch is checked in PAT-152).
import { setIcon } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { dropPicture, dropSlots, textChange, type Galleries, type PictureRef } from "../core/regroup";

/** Distance from the scroller's top or bottom edge where auto-scroll starts, and its top speed. */
const EDGE = 56;
const MAX_SPEED = 20; // px per frame at the very edge
/** The pointer must move this far before a press becomes a drag, so a click on the grip does nothing. */
const THRESHOLD = 4;
const LABEL = "Drag to move";

type Source = () => { view: EditorView; at: PictureRef; galleries: Galleries } | null;
const sources = new WeakMap<HTMLElement, Source>();

/**
 * Show the drag grip in `embed`'s hover bar, as its first button. `source` says, when a drag
 * starts, which picture it is and where; it returns null when the picture can no longer be dragged.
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
  // Named by aria-label, which Obsidian shows as a tooltip, like its own buttons in this bar.
  const grip = bar.createDiv({ cls: "embed-action patchwork-drag-grip", attr: { "aria-label": LABEL } });
  setIcon(grip, "move");
  bar.prepend(grip);
  // mousedown, not only pointerdown: stop the editor moving its cursor or selecting the picture.
  grip.addEventListener("mousedown", (e) => { e.preventDefault(); e.stopPropagation(); });
  grip.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); });
  grip.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const s = sources.get(embed)?.();
    if (s) press(e, embed, grip, s.view, s.at, s.galleries);
  });
}

/** Take the grip off a picture. */
export function removeDragGrip(embed: HTMLElement): void {
  embed.querySelector(":scope > .embed-actions > .patchwork-drag-grip")?.remove();
  sources.delete(embed);
}

/** The pointer went down on the grip: follow it, and start dragging once it has moved a little. */
function press(e: PointerEvent, embed: HTMLElement, grip: HTMLElement, view: EditorView, at: PictureRef, galleries: Galleries): void {
  e.preventDefault();
  e.stopPropagation();
  const lines = view.state.doc.toString().split("\n");
  const before = view.state.doc;
  const slots = dropSlots(lines, at, galleries);
  if (!slots.length) return;
  const doc = view.dom.ownerDocument;
  const win = doc.defaultView ?? window;
  // Followed on the document. Once dragging, the pointer is captured by the editor's own element:
  // scrolling the picture out of view lets CodeMirror remove the picture's element, grip included, and
  // events captured by a removed element no longer arrive.
  let captor: HTMLElement = grip;
  grip.setPointerCapture(e.pointerId);

  let x = e.clientX, y = e.clientY, raf = 0, target: number | null = null;
  let ghost: HTMLElement | null = null, line: HTMLElement | null = null;
  const dragging = () => ghost !== null;

  const begin = () => {
    // No tooltip during the drag: Obsidian shows one from aria-label, and it would stay up.
    grip.removeAttribute("aria-label");
    doc.body.querySelectorAll(".tooltip").forEach((t) => t.remove());
    ghost = doc.body.createDiv({ cls: "patchwork-drag-ghost" });
    const img = embed.querySelector("img");
    if (img) ghost.createEl("img", { attr: { src: img.currentSrc || img.src, alt: "" } });
    line = doc.body.createDiv({ cls: "patchwork-drop-line" });
    dim();
    try { view.dom.setPointerCapture(e.pointerId); captor = view.dom; } catch { /* the grip keeps it */ }
    grip.addClass("is-dragging");
  };

  /** Dim the picture in place, again if CodeMirror has drawn it anew (scrolled out of view and back). */
  let shownEmbed = embed;
  const dim = () => {
    if (!shownEmbed.isConnected) {
      try {
        const { node } = view.domAtPos(before.line(at.line + 1).from);
        const el = node instanceof HTMLElement ? node : node.parentElement;
        const found = el?.closest(".cm-line, .cm-embed-block")?.querySelector<HTMLElement>(".image-embed") ?? el?.querySelector<HTMLElement>(".image-embed");
        if (found) shownEmbed = found;
      } catch { /* not drawn now */ }
    }
    shownEmbed.addClass("patchwork-dragging");
  };

  /** The slot nearest the pointer, by the document's line heights (known even off screen). */
  const place = () => {
    if (!ghost || !line) return;
    // The note changed under the drag (a sync, another pane): its places no longer match. Cancel.
    if (view.state.doc !== before) { finish(false); return; }
    ghost.setCssProps({ "--patchwork-drag-x": `${x + 12}px`, "--patchwork-drag-y": `${y + 12}px` });
    const top = view.documentTop;
    let best: { slot: number; y: number } | null = null;
    for (const slot of slots) {
      const sy = slotY(view, lines, slot) + top;
      if (!best || Math.abs(sy - y) < Math.abs(best.y - y)) best = { slot, y: sy };
    }
    target = best?.slot ?? null;
    dim();
    const scroller = view.scrollDOM.getBoundingClientRect();
    const shown = !!best && best.y >= scroller.top && best.y <= scroller.bottom;
    line.toggleClass("is-shown", shown);
    if (best) {
      const content = view.contentDOM.getBoundingClientRect();
      line.setCssProps({ "--patchwork-drop-top": `${best.y - 1.5}px`, "--patchwork-drop-left": `${content.left}px`, "--patchwork-drop-width": `${content.width}px` });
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

  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    x = ev.clientX; y = ev.clientY;
    if (!dragging()) {
      if (Math.hypot(x - e.clientX, y - e.clientY) < THRESHOLD) return;
      begin();
    }
    if (!raf) raf = win.requestAnimationFrame(tick);
  };

  const finish = (drop: boolean) => {
    if (captor.hasPointerCapture(e.pointerId)) captor.releasePointerCapture(e.pointerId);
    doc.removeEventListener("pointermove", move, true);
    doc.removeEventListener("pointerup", up, true);
    doc.removeEventListener("pointercancel", cancel, true);
    doc.removeEventListener("keydown", esc, true);
    if (raf) win.cancelAnimationFrame(raf);
    const was = dragging();
    ghost?.remove(); line?.remove();
    ghost = null; line = null;
    embed.removeClass("patchwork-dragging");
    shownEmbed.removeClass("patchwork-dragging");
    grip.removeClass("is-dragging");
    grip.setAttribute("aria-label", LABEL);
    // Only if the note is as it was when the drag started; otherwise the change could land elsewhere.
    if (!drop || !was || target === null || view.state.doc !== before) return;
    const moved = dropPicture(lines, at, galleries, target);
    const change = moved && textChange(lines.join("\n"), moved.lines.join("\n"));
    if (!moved || !change) return;
    // One change, one undo step. The cursor goes to the start of the picture's line, as Move up/down
    // puts it, and the editor takes focus so Undo works at once.
    const anchor = moved.lines.slice(0, moved.line).reduce((n, l) => n + l.length + 1, 0);
    view.dispatch({ changes: change, selection: { anchor }, userEvent: "move.drop" });
    view.focus();
  };
  const up = (ev: PointerEvent) => { if (ev.pointerId === e.pointerId) finish(true); };
  const cancel = (ev: PointerEvent) => { if (ev.pointerId === e.pointerId) finish(false); };
  const esc = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    ev.stopPropagation();
    finish(false);
  };
  doc.addEventListener("pointermove", move, true);
  doc.addEventListener("pointerup", up, true);
  doc.addEventListener("pointercancel", cancel, true);
  doc.addEventListener("keydown", esc, true);
}

/**
 * Where the drop line for `slot` goes, from the top of the document: halfway across the gap between the
 * block before the slot and the line it goes before, or just below the last block for the end.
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
