// Shared DOM side of the auto-gallery: lays cells out as justified rows inside a wrapper and keeps
// them correct as the width changes and as images load. Used by both Reading view and Live Preview.
import { focusToPosition, type Point } from "../core/focus";
import { layoutGalleryRows, ROW_TARGET_PX } from "../core/rows";
import { frameValues } from "../core/frame";
import type { PatchworkSettings } from "../core/settings";

export interface MountOptions {
  settings: PatchworkSettings;
  /** One element per image; each already contains its image (or embed). */
  cells: HTMLElement[];
  /** Aspect ratio of image i, or NaN while unknown. */
  getAspect: (i: number) => number;
  /** Shape forced on image i's cell (`pw:crop`, width / height), if any. The image covers the cell. */
  getCrop?: (i: number) => number | undefined;
  /** Width to lay out at immediately, before the wrapper is attached. */
  initialWidth?: number;
  /** Elements to keep appended to the wrapper after every layout (e.g. the edit button). */
  keep?: HTMLElement[];
  /** Focal point of image i (`pw:focus`), if it has one. Applied per cell once the cell's shape is known. */
  getFocus?: (i: number) => Point | undefined;
  /** Hide the wrapper until the first real layout (avoids a flash of full-size images). */
  hideUntilLaidOut?: boolean;
  onLayout?: (totalHeight: number, width: number) => void;
}

export interface Mounted { relayout: () => void; dispose: () => void }

/**
 * Let a picture's cell be reached with Tab and opened with Enter or Space (the lightbox listens), named
 * by `name`. Reading view only: in the editor, focusable cells would take focus away from the text.
 */
export function makeOpenable(cell: HTMLElement, name: string): void {
  // Named by a hidden label, not aria-label: Obsidian shows any aria-label as a tooltip on hover.
  const label = cell.ownerDocument.createElement("span");
  label.className = "pthwk-sr-only";
  label.id = `pthwk-pic-${++pictureLabels}`;
  label.textContent = `Open ${name} in the image viewer`;
  cell.append(label);
  cell.tabIndex = 0;
  cell.setAttribute("role", "button");
  cell.setAttribute("aria-labelledby", label.id);
  // Live Preview renders a collage's content before attaching it to the editor, so whether a cell is in
  // the editor is only known once it is attached. There it must not take focus from the text.
  whenAttached(cell, () => {
    if (!cell.closest(".cm-editor")) return;
    label.remove();
    cell.removeAttribute("tabindex");
    cell.removeAttribute("role");
    cell.removeAttribute("aria-labelledby");
  });
}

let pictureLabels = 0;

/** Run `fn` once `el` is in a document, checking each frame for a short while (it is usually at once). */
function whenAttached(el: HTMLElement, fn: () => void, frames = 30): void {
  if (el.isConnected) { fn(); return; }
  if (frames <= 0) return;
  const win = el.ownerDocument.defaultView ?? window;
  win.requestAnimationFrame(() => whenAttached(el, fn, frames - 1));
}

export function mountRows(wrap: HTMLElement, o: MountOptions): Mounted {
  const s = o.settings;
  wrap.style.setProperty("--pthwk-gap", `${s.gap}px`);
  wrap.style.setProperty("--pthwk-radius", `${s.radius}px`);
  // The frame is set per gallery too, since a note can give its galleries their own.
  const frame = frameValues(s.frame, s.frameColor);
  wrap.style.setProperty("--pthwk-frame-width", frame.width);
  wrap.style.setProperty("--pthwk-frame-edge", frame.edge);
  wrap.style.setProperty("--pthwk-frame-color", frame.color);

  let lastKey = "";
  let raf = 0;
  let disposed = false;

  const layout = (width: number): boolean => {
    const aspects = o.cells.map((_, i) => o.getAspect(i));
    // A cropped image's cell takes the crop's shape, known even before the image loads.
    const shapes = aspects.map((a, i) => o.getCrop?.(i) ?? a);
    const key = `${width}|${aspects.join(",")}|${shapes.join(",")}`;
    if (key === lastKey) return false; // only a width or aspect change needs a relayout
    lastKey = key;
    const rows = layoutGalleryRows(shapes, { width, gap: s.gap, maxPerRow: s.maxPerRow });
    const total = rows.reduce((sum, r) => sum + r.height, 0) + s.gap * Math.max(0, rows.length - 1);
    wrap.style.height = `${total}px`; // explicit, so content can never change the block's size by itself
    wrap.replaceChildren(
      ...rows.map((r, ri) => {
        const rowEl = document.createElement("div");
        rowEl.className = "pthwk-row";
        rowEl.style.height = `${r.height}px`;
        if (ri > 0) rowEl.style.marginTop = `${s.gap}px`; // inline too: survives theme overrides
        // The same row as proportions of its pictures' total width. Print styles size rows from the
        // page's width with these, since an exported page is narrower than the width laid out here.
        const pictures = r.widths.reduce((a, b) => a + b, 0);
        rowEl.style.setProperty("--pthwk-n", String(r.indices.length));
        rowEl.style.setProperty("--pthwk-h", String(r.height / pictures));
        r.indices.forEach((idx, j) => {
          o.cells[idx].style.width = `${r.widths[j]}px`;
          o.cells[idx].style.setProperty("--pthwk-w", String(r.widths[j] / pictures));
          rowEl.appendChild(o.cells[idx]);
          // A cropped image, or a row that hit the height cap, is cropped: keep each focal point in view.
          const focus = o.getFocus?.(idx);
          const img = o.cells[idx].querySelector("img");
          if (img) {
            if (focus && Number.isFinite(aspects[idx])) {
              const pos = focusToPosition(focus, aspects[idx], r.widths[j] / r.height);
              img.style.objectPosition = `${pos.x}% ${pos.y}%`;
            } else img.style.objectPosition = "";
          }
        });
        return rowEl;
      }),
      ...(o.keep ?? []),
    );
    if (o.hideUntilLaidOut) wrap.style.visibility = "";
    o.onLayout?.(total, width);
    return true;
  };

  const run = () => {
    raf = 0;
    if (disposed) return;
    const width = Math.floor(wrap.clientWidth);
    if (width > 0) layout(width);
  };
  const relayout = () => { if (!raf && !disposed) raf = requestAnimationFrame(run); };

  if (o.hideUntilLaidOut) {
    wrap.style.visibility = "hidden";
    wrap.style.height = `${ROW_TARGET_PX}px`;
  }
  if (o.initialWidth && o.initialWidth > 0) layout(Math.floor(o.initialWidth));
  else wrap.replaceChildren(...o.cells, ...(o.keep ?? []));

  const ro = new ResizeObserver(relayout);
  ro.observe(wrap);
  relayout();

  return {
    relayout,
    dispose: () => { disposed = true; ro.disconnect(); if (raf) cancelAnimationFrame(raf); },
  };
}
