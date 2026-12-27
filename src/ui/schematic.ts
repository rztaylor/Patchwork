// The editor dialog's previews of the block: a collage drawn on its template's grid, or a gallery laid
// out in the same justified rows as the page and scaled to fit. Each picture is a slot that can be
// selected, dragged and removed, cropped as the page would crop it.
import { setIcon } from "obsidian";
import { markInverted } from "../obsidian";
import { divIn, windowOf } from "../dom";
import { shownCaption } from "../core/caption";
import { focusToPosition } from "../core/focus";
import { pictureName } from "../core/keyboard";
import { noteGalleryOverrides, withNoteGallery } from "../core/noteSettings";
import { cropAspect } from "../core/params";
import { planGallery, plannedCellAspect } from "../core/galleryPlan";
import type { PatchworkSettings } from "../core/settings";
import { cellArea, gridAreas, UNKNOWN_ASPECT } from "../core/templates";
import { addCellCaption, mountRows } from "../gallery/layout";
import { GALLERY_PREVIEW_WIDTH, type PanelContext } from "./panelContext";
import type { Block } from "./panelSource";

/** Marks the collage preview's grid, which the layout column reshapes while Height is dragged. */
export const PREVIEW_GRID = "patchwork-schematic-grid";

export interface SlotOptions {
  /** The selected slot, or null. */
  selected: number | null;
  /** A slot clicked, or chosen with Enter or Space. */
  tap(i: number): void;
  /** A slot's remove button. */
  remove(i: number): void;
}

/** The settings this note's galleries use: the plugin's, with the note's own properties (gap, captions...). */
export function gallerySettings(ctx: PanelContext): PatchworkSettings {
  const file = ctx.app.vault.getFileByPath(ctx.source.sourcePath());
  const fm = file ? ctx.app.metadataCache.getFileCache(file)?.frontmatter : undefined;
  return withNoteGallery(ctx.getSettings(), noteGalleryOverrides(fm));
}

/** Shape (width / height) of image i's cell: its template cell in a collage, its place in a gallery row. */
export function cellAspectFor(ctx: PanelContext, b: Block, i: number): number {
  if (b.kind === "collage") return ctx.geometry(b).cells[i] ?? UNKNOWN_ASPECT;
  // A gallery tile's shape comes from the justified row it lands in: lay the rows out at the note's
  // real width with the real settings, and take this image's width over its row's height.
  // The same plan the page draws from (core/galleryPlan.ts).
  const st = gallerySettings(ctx);
  const plan = planGallery({
    aspects: b.spans.map((sp) => ctx.aspects.get(sp.embed.target) ?? NaN),
    crops: b.spans.map((sp) => cropAspect(sp.embed.params.crop)),
    width: ctx.source.pageWidth() || GALLERY_PREVIEW_WIDTH, gap: st.gap, maxPerRow: st.maxPerRow, rowHeight: st.rowHeight,
  });
  return plannedCellAspect(plan, i) ?? UNKNOWN_ASPECT;
}

function slot(ctx: PanelContext, b: Block, i: number, o: SlotOptions, cellAspect = 1): HTMLElement {
  const s = createDiv();
  s.className = "patchwork-slot" + (o.selected === i ? " is-selected" : "");
  s.dataset.slot = String(i);
  s.tabIndex = 0;
  s.setAttribute("role", "button");
  const span = b.spans[i];
  s.setAttribute("aria-label", `Image ${i + 1}: ${span.embed.params.caption ?? pictureName(null, span.embed.target)}`);
  s.setAttribute("aria-pressed", String(o.selected === i));
  s.addEventListener("keydown", (e) => {
    if (e.target !== s || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault(); e.stopPropagation();
    o.tap(i);
  });
  const src = ctx.source.imageSrc(span);
  const img = createEl("img");
  img.draggable = false;
  img.alt = "";
  if (src) img.src = src;
  markInverted(img, span.embed.target);
  // Show the crop this slot really gets: the focal point converted for the slot's shape.
  const focus = span.embed.params.focus;
  const place = () => {
    const ia = ctx.aspects.get(span.embed.target);
    if (focus && ia) {
      const pos = focusToPosition(focus, ia, cellAspect);
      img.style.objectPosition = `${pos.x}% ${pos.y}%`;
    }
  };
  img.addEventListener("load", () => {
    if (img.naturalWidth && img.naturalHeight) {
      const a = img.naturalWidth / img.naturalHeight;
      const known = ctx.aspects.get(span.embed.target);
      ctx.aspects.set(span.embed.target, a);
      place();
      // The layout was chosen from guessed shapes: redraw once the real shape is known, so it does not
      // jump later (for instance when an image is selected).
      if (known === undefined || Math.abs(known - a) > 1e-6) ctx.scheduleRender();
    }
  });
  place();
  s.append(img);
  s.createSpan({ cls: "patchwork-slot-num", text: String(i + 1) });
  const rm = s.createEl("button", { cls: "patchwork-slot-x" });
  rm.type = "button";
  rm.setAttribute("aria-label", `Remove image ${i + 1}`);
  rm.title = ctx.isDraft ? "Remove this image" : "Remove from this note";
  setIcon(rm, "x");
  rm.addEventListener("click", (e) => { e.stopPropagation(); o.remove(i); });
  return s;
}

/** What a new block shows before it has any pictures. */
function emptyDraft(): HTMLElement {
  const empty = createDiv();
  empty.className = "patchwork-draft-empty";
  empty.textContent = "Pick images from the list, add them from your device, or paste or drop them here.";
  return empty;
}

/** Marks a preview that holds the selected image, so the CSS dims the others. */
function markSelected(wrap: HTMLElement, b: Block, o: SlotOptions): void {
  wrap.toggleClass("has-selected", o.selected !== null && o.selected >= 0 && o.selected < b.spans.length);
}

/** A collage on its template's grid, with any pictures past the template's count in a strip below. */
export function collageSchematic(ctx: PanelContext, b: Block, o: SlotOptions): HTMLElement {
  const r = ctx.geometry(b);
  const wrap = createDiv();
  wrap.className = "patchwork-schematic";
  markSelected(wrap, b, o);
  const t = r.template;
  if (ctx.isDraft && !b.spans.length) {
    wrap.append(emptyDraft());
    return wrap;
  }
  if (!t) {
    wrap.classList.add("is-strip");
    b.spans.forEach((_, i) => wrap.append(slot(ctx, b, i, o)));
    return wrap;
  }
  const grid = wrap.createDiv({ cls: PREVIEW_GRID });
  // Same shape the page uses: Auto's chosen shape, or the template's own.
  grid.style.aspectRatio = String(r.shape);
  // The CSS scales the preview down to fit the room it has; it needs the shape as a number.
  grid.style.setProperty("--patchwork-shape", String(r.shape));
  grid.style.gridTemplateColumns = t.columns;
  grid.style.gridTemplateRows = t.rows;
  grid.style.gridTemplateAreas = gridAreas(t.areas);
  // The caption style the collage will have, so the preview shows it too.
  const overlay = (b.overrides.captions ?? ctx.getSettings().collageCaptions) === "overlay";
  grid.classList.toggle("patchwork-captions-overlay", overlay);
  for (let i = 0; i < t.count && i < b.spans.length; i++) {
    const s = slot(ctx, b, i, o, r.cells[i]);
    s.style.gridArea = cellArea(i);
    if (overlay) addCellCaption(s, shownCaption(b.spans[i].embed.params.caption));
    grid.append(s);
  }
  if (r.overflow.length) {
    wrap.addClass("has-extra");
    const extra = wrap.createDiv({ cls: "patchwork-schematic-extra" });
    extra.createDiv({ cls: "patchwork-panel-hint", text: `A collage holds up to ${t.count} images. These ones are shown as a gallery after it${ctx.isDraft ? "." : "; select one and split before it to make a collage of the rest."}` });
    const row = extra.createDiv({ cls: "patchwork-schematic is-strip" });
    // Slots in the extra row take part in dragging too.
    r.overflow.forEach((i) => row.append(slot(ctx, b, i, o)));
  }
  return wrap;
}

/**
 * A gallery in the same justified rows as the page: laid out at the note's real width, then scaled
 * down to fit this column, so tile shapes and crops match what the gallery will look like. Its layout
 * observers are released when the dialog next redraws or closes.
 */
export function gallerySchematic(ctx: PanelContext, b: Block, o: SlotOptions): HTMLElement {
  const wrap = createDiv();
  wrap.className = "patchwork-schematic patchwork-gallery-preview";
  markSelected(wrap, b, o);
  if (ctx.isDraft && !b.spans.length) {
    wrap.append(emptyDraft());
    return wrap;
  }
  const pageWidth = ctx.source.pageWidth() || GALLERY_PREVIEW_WIDTH;
  // Made in the dialog's document, so its layout is on that window's clock from the start.
  const inner = divIn(ctx.source.doc);
  inner.className = "patchwork-gallery-inner";
  inner.style.width = `${pageWidth}px`;
  const mounted = mountRows(inner, {
    settings: gallerySettings(ctx),
    cells: b.spans.map((_, i) => slot(ctx, b, i, o)),
    getAspect: (i) => ctx.aspects.get(b.spans[i].embed.target) ?? NaN,
    getCrop: (i) => cropAspect(b.spans[i].embed.params.crop),
    getFocus: (i) => b.spans[i].embed.params.focus,
    getCaption: (i) => shownCaption(b.spans[i].embed.params.caption),
    initialWidth: pageWidth,
  });
  wrap.append(inner);
  const fit = () => {
    const w = wrap.clientWidth;
    if (w > 0) inner.style.setProperty("--patchwork-fit", String(Math.min(1, w / pageWidth)));
  };
  const ro = new (windowOf(ctx.source.doc).ResizeObserver)(fit);
  ro.observe(wrap);
  ctx.addCleanup(() => { ro.disconnect(); mounted.dispose(); });
  return wrap;
}
