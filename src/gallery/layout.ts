// Shared DOM side of the auto-gallery: lays cells out as justified rows inside a wrapper and keeps
// them correct as the width changes and as images load. Used by both Reading view and Live Preview.
import { focusToPosition, type Point } from "../core/focus";
import { planGallery } from "../core/galleryPlan";
import { layoutLoop } from "../core/layoutLoop";
import { frameValues } from "../core/frame";
import type { GalleryCaptions, GalleryRowSettings } from "../core/settings";
import { divIn, followWindow, windowOf } from "../dom";

export interface MountOptions {
  /** Only a gallery's own settings: a caller that redraws by a key can then key on all of them. */
  settings: GalleryRowSettings;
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
  /**
   * The element to follow to another window (`followWindow`); the wrapper by default. Give one when the
   * wrapper can have an outline, which would flash: following animates the element's outline colour.
   */
  follow?: HTMLElement;
  /** Hide the wrapper until the first real layout (avoids a flash of full-size images). */
  hideUntilLaidOut?: boolean;
  onLayout?: (totalHeight: number, width: number) => void;
  /** Caption of image i, shown in the note when captions are under or over the pictures. */
  getCaption?: (i: number) => string | undefined;
  /** Where captions show; defaults to the gallery setting (a collage's extra pictures pass the collage's). */
  captions?: GalleryCaptions;
}

/** Rough height of the caption band under a row, in px, for the editor's height estimate only. */
const UNDER_BAND_ESTIMATE = 22;

/**
 * Add the caption, shown in the note, to a picture's cell. Hidden from screen readers: the cell is already
 * named after the caption ("Open <caption> in the image viewer"), and the picture keeps it as alt text.
 */
export function addCellCaption(cell: HTMLElement, text: string | undefined): void {
  cell.querySelector(":scope > .patchwork-cell-caption")?.remove();
  if (!text) return;
  const cap = createDiv();
  cap.className = "patchwork-cell-caption";
  cap.setAttribute("aria-hidden", "true");
  const span = createSpan();
  span.textContent = text;
  cap.append(span);
  cell.append(cap);
}

export interface Mounted { relayout: () => void; dispose: () => void }

/**
 * Let a picture's cell be reached with Tab and opened with Enter or Space (the lightbox listens), named
 * by `name`. Reading view only: in the editor, focusable cells would take focus away from the text. Obsidian
 * draws an editor's callouts and embeds before putting them there, so ask only once the cell is in the page.
 */
export function makeOpenable(cell: HTMLElement, name: string): void {
  // Named by a hidden label, not aria-label: Obsidian shows any aria-label as a tooltip on hover.
  const label = createSpan();
  label.className = "patchwork-sr-only";
  label.id = `patchwork-pic-${++pictureLabels}`;
  label.textContent = `Open ${name} in the image viewer`;
  cell.append(label);
  cell.tabIndex = 0;
  cell.setAttribute("role", "button");
  cell.setAttribute("aria-labelledby", label.id);
}

let pictureLabels = 0;

export function mountRows(wrap: HTMLElement, o: MountOptions): Mounted {
  const s = o.settings;
  wrap.style.setProperty("--patchwork-gap", `${s.gap}px`);
  wrap.style.setProperty("--patchwork-radius", `${s.radius}px`);
  // The frame is set per gallery too, since a note can give its galleries their own.
  const frame = frameValues(s.frame, s.frameColor);
  wrap.style.setProperty("--patchwork-frame-width", frame.width);
  wrap.style.setProperty("--patchwork-frame-edge", frame.edge);
  wrap.style.setProperty("--patchwork-frame-color", frame.color);
  const captions = o.captions ?? s.galleryCaptions;
  wrap.classList.toggle("patchwork-captions-under", captions === "under");
  wrap.classList.toggle("patchwork-captions-overlay", captions === "overlay");
  const caption = (i: number) => (captions === "lightbox" ? undefined : o.getCaption?.(i));
  o.cells.forEach((cell, i) => addCellCaption(cell, caption(i)));

  let lastKey = "";

  const layout = (width: number): boolean => {
    const aspects = o.cells.map((_, i) => o.getAspect(i));
    // A cropped image's cell takes the crop's shape, known even before the image loads.
    const shapes = aspects.map((a, i) => o.getCrop?.(i) ?? a);
    const key = `${width}|${aspects.join(",")}|${shapes.join(",")}`;
    if (key === lastKey) return false; // only a width or aspect change needs a relayout
    lastKey = key;
    const plan = planGallery({
      aspects, crops: o.cells.map((_, i) => o.getCrop?.(i)), width, gap: s.gap, maxPerRow: s.maxPerRow, rowHeight: s.rowHeight,
      // Captions underneath: a band below each row that has one, sized by CSS from the caption font.
      hasCaption: captions === "under" ? (i) => !!caption(i) : undefined,
    });
    const { height: total, bands: nBands } = plan;
    // explicit, so content can never change the block's size by itself
    // As variables rather than inline sizes, so print styles can resize the block without !important.
    wrap.style.setProperty("--patchwork-gallery-h", nBands ? `calc(${total}px + ${nBands} * var(--patchwork-under-h))` : `${total}px`);
    wrap.replaceChildren(
      ...plan.rows.map((r, ri) => {
        const rowEl = divIn(wrap);
        rowEl.className = "patchwork-row";
        rowEl.style.setProperty("--patchwork-row-h", r.band ? `calc(${r.height}px + var(--patchwork-under-h))` : `${r.height}px`);
        rowEl.style.setProperty("--patchwork-band", r.band ? "var(--patchwork-under-h)" : "0px");
        if (ri > 0) rowEl.style.marginTop = `${s.gap}px`; // inline too: survives theme overrides
        // The same row as proportions of its pictures' total width. Print styles size rows from the
        // page's width with these, since an exported page is narrower than the width laid out here.
        rowEl.style.setProperty("--patchwork-n", String(r.cells.length));
        rowEl.style.setProperty("--patchwork-h", String(r.heightShare));
        // A capped row narrower than the gallery (PAT-193): print keeps it the same share of the page.
        if (r.fill < 1) rowEl.style.setProperty("--patchwork-fill", String(r.fill));
        for (const c of r.cells) {
          const cell = o.cells[c.index];
          cell.style.setProperty("--patchwork-cell-w", `${c.width}px`);
          cell.style.setProperty("--patchwork-w", String(c.share));
          rowEl.appendChild(cell);
          // A cropped image, or a row that hit the height cap, is cropped: keep each focal point in view.
          const focus = o.getFocus?.(c.index);
          const img = cell.querySelector("img");
          if (img) {
            if (focus && Number.isFinite(aspects[c.index])) {
              const pos = focusToPosition(focus, aspects[c.index], c.aspect);
              img.style.objectPosition = `${pos.x}% ${pos.y}%`;
            } else img.style.removeProperty("object-position");
          }
        }
        return rowEl;
      }),
      ...(o.keep ?? []),
    );
    if (o.hideUntilLaidOut) wrap.removeClass("patchwork-laying-out");
    o.onLayout?.(total + nBands * UNDER_BAND_ESTIMATE, width);
    return true;
  };

  // Frames and size reports come from the window the gallery is in. Reading view makes a gallery in the main
  // window and puts it in a popout's page afterwards, and a pane can be moved from one window to another.
  let win = windowOf(wrap);
  let ro: ResizeObserver | null = null;
  const loop = layoutLoop({
    requestFrame: (run) => win.requestAnimationFrame(run),
    cancelFrame: (id) => win.cancelAnimationFrame(id),
    measure: () => wrap.clientWidth,
    layout,
    rearm: () => { ro?.unobserve(wrap); ro?.observe(wrap); },
  });
  const relayout = loop.schedule;

  if (o.hideUntilLaidOut) {
    wrap.addClass("patchwork-laying-out");
    wrap.style.setProperty("--patchwork-gallery-h", `${s.rowHeight}px`);
  }
  if (o.initialWidth && o.initialWidth > 0) layout(Math.floor(o.initialWidth));
  else wrap.replaceChildren(...o.cells, ...(o.keep ?? []));

  const unfollow = followWindow(o.follow ?? wrap, (now) => {
    win = now;
    ro = new win.ResizeObserver((entries) => loop.sized(entries[entries.length - 1]?.contentRect.width ?? 0));
    ro.observe(wrap);
    relayout();
    return () => { ro?.disconnect(); loop.leave(); };
  });

  return { relayout, dispose: () => { unfollow(); loop.dispose(); } };
}
