// Shared DOM side of the auto-gallery: lays cells out as justified rows inside a wrapper and keeps
// them correct as the width changes and as images load. Used by both Reading view and Live Preview.
import { focusToPosition, type Point } from "../core/focus";
import { layoutRows } from "../core/rows";

export interface GallerySettings {
  /** Master switch for the auto-gallery. */
  enabled: boolean;
  targetHeight: number;
  maxPerRow: number;
  gap: number;
  radius: number;
  /** Treat several images on one line as a gallery. */
  sameLine: boolean;
}

export const DEFAULT_GALLERY_SETTINGS: GallerySettings = {
  enabled: true,
  targetHeight: 240,
  maxPerRow: 4,
  gap: 6,
  radius: 4,
  sameLine: false,
};

export interface MountOptions {
  settings: GallerySettings;
  /** One element per image; each already contains its image (or embed). */
  cells: HTMLElement[];
  /** Aspect ratio of image i, or NaN while unknown. */
  getAspect: (i: number) => number;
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

export function mountRows(wrap: HTMLElement, o: MountOptions): Mounted {
  const s = o.settings;
  wrap.style.setProperty("--pthwk-gap", `${s.gap}px`);
  wrap.style.setProperty("--pthwk-radius", `${s.radius}px`);

  let lastKey = "";
  let raf = 0;
  let disposed = false;

  const layout = (width: number): boolean => {
    const aspects = o.cells.map((_, i) => o.getAspect(i));
    const key = `${width}|${aspects.join(",")}`;
    if (key === lastKey) return false; // only a width or aspect change needs a relayout
    lastKey = key;
    const rows = layoutRows(aspects, { width, gap: s.gap, targetHeight: s.targetHeight, maxPerRow: s.maxPerRow });
    const total = rows.reduce((sum, r) => sum + r.height, 0) + s.gap * Math.max(0, rows.length - 1);
    wrap.style.height = `${total}px`; // explicit, so content can never change the block's size by itself
    wrap.replaceChildren(
      ...rows.map((r) => {
        const rowEl = document.createElement("div");
        rowEl.className = "pthwk-row";
        rowEl.style.height = `${r.height}px`;
        r.indices.forEach((idx, j) => {
          o.cells[idx].style.width = `${r.widths[j]}px`;
          rowEl.appendChild(o.cells[idx]);
          // A row that hit the height cap crops its images; keep each focal point in view.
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
    wrap.style.height = `${s.targetHeight}px`;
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
