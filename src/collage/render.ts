// DOM side of collage rendering. Works on the callout element Obsidian has already rendered
// (same structure in Reading view and Live Preview): it moves the existing embed elements
// into a CSS grid built from template data. Images are never cloned or re-fetched.
import { cropAspect } from "../core/crop";
import { NOTE_OFF_CLASS } from "../core/noteSettings";
import { parseCalloutType, startsWithCollageHeader } from "../core/header";
import { focusToPosition } from "../core/focus";
import { frameValues } from "../core/frame";
import { parseCollageMetadata } from "../core/overrides";
import { collageInputs, collageKey, type CollageInputs, type CollageRead } from "../core/collageInputs";
import { bandCells, cellArea, gridAreas, templateBands, type Template } from "../core/templates";
import { requestEdit, requestSettings } from "../ui/editBridge";
import { createToolbar } from "../ui/toolbar";
import { drawnAt } from "../livePreview/drawnPlace";
import { showLines } from "../livePreview/selectedBlock";
import type { PatchworkSettings } from "../core/settings";
import { addCellCaption, makeOpenable, mountRows, type Mounted } from "../gallery/layout";
import { COLLAGE_CALLOUT, EDITOR, EMBED, embedCaption, embedHost, embedName, embedParams, imageIn, isOwn, MEDIA_EMBEDS, naturalAspect, ownEmbeds } from "../gallery/embeds";
import { divIn, windowOf } from "../dom";

interface Item { host: HTMLElement; img: HTMLImageElement }

/** Set on a callout whose pictures carry their places. */
const NUMBERED = "data-patchwork-numbered";

/**
 * Write each picture's place in the note on it, while a new callout still holds them in that order. Embeds
 * without a picture count too: a missing file can arrive later, and belongs in its own place. Places and mark
 * are on the elements, so a copy of the plugin loaded later finds them. The mark is the callout's own: after
 * an edit Obsidian makes a new callout but may put pictures of the old one in it, with their old places.
 */
function numberPictures(callout: HTMLElement, content: HTMLElement): void {
  if (callout.hasAttribute(NUMBERED) || content.querySelector(":scope > .patchwork-collage")) return;
  callout.setAttribute(NUMBERED, "");
  // The pictures of a collage inside a collage are the outer one's too, which has numbered them in order.
  const outer = callout.parentElement?.closest<HTMLElement>(`[${NUMBERED}]`);
  if (outer && isOwn(outer, callout)) return;
  content.querySelectorAll<HTMLElement>(`${EMBED}, img`).forEach((el, i) => { if (isOwn(content, el)) el.dataset.patchworkPlace = String(i); });
}

/** The pictures to draw, in note order: what the collage embeds and has an image. */
function collectItems(content: HTMLElement): Item[] {
  return ownEmbeds(content).flatMap((host) => {
    const img = imageIn(host);
    return img ? [{ host, img }] : [];
  });
}

/**
 * Two collages joined by deleting the blank line between them leave the second header inside the
 * first as plain text ("[!collage-3b]"). Blank it out so the page shows one collage; the editor
 * dialog removes the line from the note.
 */
function hideStrayHeaders(content: HTMLElement): void {
  const walker = content.ownerDocument.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const hits: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (startsWithCollageHeader(n.textContent ?? "")) hits.push(n as Text);
  hits.forEach((t) => { t.textContent = ""; });
}

/** True once every embed in a collage has an image (Reading view creates them asynchronously). */
function collageSettled(content: HTMLElement): boolean {
  const embeds = Array.from(content.querySelectorAll(MEDIA_EMBEDS)).filter((el) => isOwn(content, el));
  const imgs = Array.from(content.querySelectorAll("img")).filter((img) => isOwn(content, img));
  return imgs.length > 0 && embeds.length === imgs.filter((img) => embedHost(img) !== img).length;
}

/**
 * Put a drawn collage back as Obsidian draws a callout: its pictures stacked in order, in one paragraph
 * as the note's lines make them. Used when its note turns Patchwork off (`patchwork: false`).
 */
function unrenderCollage(callout: HTMLElement, content: HTMLElement): void {
  if (!callout.classList.contains("patchwork-collage-callout")) return;
  callout.classList.remove("patchwork-collage-callout");
  const items = collectItems(content);
  content.querySelectorAll(":scope > .patchwork-collage, :scope > .patchwork-extras").forEach((n) => n.remove());
  if (items.length === 0) return;
  const p = divIn(callout).createEl("p");
  items.forEach(({ host, img }, i) => {
    img.style.removeProperty("object-position");
    if (i > 0) p.createEl("br");
    p.append(host);
  });
  content.prepend(p);
}

/** What a collage's callout says and holds now: the part of its inputs that is read from the page. */
function readCollage(callout: HTMLElement, templateId: string | null, items: Item[]): CollageRead {
  return {
    templateId,
    own: parseCollageMetadata(callout.getAttribute("data-callout-metadata") ?? ""),
    pictures: items.map(({ host, img }) => {
      const params = embedParams(host);
      return { aspect: naturalAspect(img), focus: params.focus, crop: cropAspect(params.crop), caption: embedCaption(host), name: embedName(host) };
    }),
    inEditor: !!callout.closest(EDITOR),
  };
}

/** What shows something without any text: embeds (a video, a sound, a PDF), maths, and media or controls written as HTML. */
const SHOWN_WITHOUT_TEXT = `${EMBED}, .math, img, video, audio, iframe, object, embed, svg, canvas, hr, input, button, select, textarea, progress, meter`;

/**
 * Clear up a paragraph once its pictures are in the grid: removed if nothing in it shows any more, whatever
 * tags stood around the pictures. A video, a sound or a PDF stays below the pictures, without the line breaks
 * that stood between them. A paragraph with text is left as it is.
 */
function tidyParagraph(p: HTMLElement): void {
  if ((p.textContent ?? "").trim()) return;
  if (!p.querySelector(SHOWN_WITHOUT_TEXT)) { p.remove(); return; }
  p.querySelectorAll(":scope > br").forEach((br) => {
    const next = br.nextElementSibling;
    if (!br.previousElementSibling || !next || next.tagName === "BR") br.remove();
  });
}

/**
 * Draw a collage from its inputs, moving its pictures (`items`, in note order) into the grid. The header,
 * the pictures' parameters and the settings reach it only through `d`; `callout` is where it draws, and
 * what the toolbar's buttons find the collage's lines by. Returns the gallery of the pictures past the
 * ninth, if there is one, for the caller to tear down before the next draw.
 */
function drawCollage(callout: HTMLElement, content: HTMLElement, items: Item[], d: CollageInputs): Mounted | null {
  const { own, geometry, captions, pictures } = d;
  callout.classList.add("patchwork-collage-callout");
  content.querySelectorAll(":scope > .patchwork-collage, :scope > .patchwork-extras").forEach((n) => n.remove());
  const t = geometry.template;
  if (!t) {
    // Fewer than 2 images (or no templates yet): leave the plain stack, putting back any pictures the
    // removed grid held, so they are never lost.
    items.forEach(({ host }) => { if (!content.contains(host)) content.append(host); });
    return null;
  }

  const grid = divIn(callout);
  grid.className = "patchwork-collage";
  grid.dataset.template = t.id;
  grid.classList.toggle("patchwork-captions-overlay", captions === "overlay");
  // Gap and corner radius default to the plugin-wide values (CSS variables on the page); a collage
  // that sets its own overrides them for itself only.
  if (own.gap !== undefined) grid.style.setProperty("--patchwork-collage-gap", `${own.gap}px`);
  if (own.radius !== undefined) grid.style.setProperty("--patchwork-collage-radius", `${own.radius}px`);
  // A collage's own frame or colour: whichever it does not set still follows the default.
  if (own.frame !== undefined) {
    const f = frameValues(own.frame, "auto");
    grid.style.setProperty("--patchwork-collage-frame-width", f.width);
    grid.style.setProperty("--patchwork-collage-frame-edge", f.edge);
  }
  if (own.frameColor !== undefined) grid.style.setProperty("--patchwork-collage-frame-color", frameValues("none", own.frameColor).color);
  const shape = geometry.shape ?? undefined;
  grid.dataset.baseAspect = String(geometry.baseAspect);
  // The shape is a variable: the collage's aspect-ratio reads it, and print styles size each band from it.
  if (shape) grid.style.setProperty("--patchwork-aspect", String(shape));
  else grid.style.removeProperty("--patchwork-aspect");
  // The grid is drawn as stacked bands, split wherever no picture spans the line (see styles.css).
  // On screen they add up to the same grid; in print a page may break between bands, never
  // through a picture.
  const bands = templateBands(t);
  grid.style.setProperty("--patchwork-row-gaps", String(bands.reduce((n, b) => n + b.tracks, 0) - 1));
  const bandEls: HTMLElement[] = [];
  for (const b of bands) {
    const band = divIn(callout);
    band.className = "patchwork-collage-band";
    band.style.setProperty("--patchwork-share", String(b.share));
    band.style.setProperty("--patchwork-tracks", String(b.tracks));
    band.style.gridTemplateColumns = t.columns;
    band.style.gridTemplateRows = b.rows;
    band.style.gridTemplateAreas = gridAreas(b.areas);
    bandEls.push(band);
    grid.appendChild(band);
  }

  const cellEls = items.slice(0, t.count).map(({ host, img }, i) => {
    const cell = divIn(callout);
    cell.className = "patchwork-collage-cell";
    // The page holds cells band by band, which is not always note order; the lightbox reads this.
    cell.dataset.patchworkIndex = String(i);
    cell.style.gridArea = cellArea(i);
    // The focal point is converted per cell from the image's and the cell's shapes. Until the image
    // has loaded its shape is unknown (it re-renders on load), so it stays centred.
    const { focus, aspect } = pictures[i];
    if (focus && Number.isFinite(aspect)) {
      const pos = focusToPosition(focus, aspect, geometry.cells[i]);
      img.style.objectPosition = `${pos.x}% ${pos.y}%`;
    } else img.style.removeProperty("object-position");
    cell.appendChild(host);
    if (captions === "overlay") addCellCaption(cell, pictures[i].caption);
    if (d.openable) makeOpenable(cell, pictures[i].name);
    return cell;
  });
  bandCells(t).forEach((cells, b) => cells.forEach((i) => bandEls[b].appendChild(cellEls[i])));

  // Toolbar: always built, shown by CSS only inside the editor (Reading view stays read-only).
  grid.appendChild(createToolbar({
    onEdit: () => { const ref = drawnAt(callout); if (ref) requestEdit(ref); },
    onSource: () => { const ref = drawnAt(callout); if (ref) showLines(ref.view, ref.pos); },
    onSettings: (anchor) => { const ref = drawnAt(callout); requestSettings({ anchor, kind: "collage", view: ref?.view, pos: ref?.pos, blockEl: grid }); },
  }));

  if (geometry.mismatch && d.inEditor) {
    const badge = createDiv();
    badge.className = "patchwork-badge";
    badge.textContent = `${items.length} images, template "${d.templateId}" has ${items.length === t.count ? "a different count" : "fewer or more cells"}: using ${t.id}`;
    grid.appendChild(badge);
  }
  content.prepend(grid);

  // A collage holds up to 9 images. Any after the ninth are shown as a gallery straight after it,
  // so nothing is hidden (to split them into collages of their own, use the editor).
  let gallery: Mounted | null = null;
  if (d.extras) {
    const extras = items.slice(t.count);
    const extra = (j: number) => pictures[t.count + j];
    const wrap = divIn(callout);
    wrap.className = "patchwork-gallery patchwork-extras";
    const cells = extras.map(({ host }, j) => {
      const cell = divIn(callout);
      cell.className = "patchwork-cell";
      cell.dataset.patchworkIndex = String(t.count + j);
      cell.appendChild(host);
      if (d.openable) makeOpenable(cell, extra(j).name);
      return cell;
    });
    grid.after(wrap);
    gallery = mountRows(wrap, {
      settings: d.extras,
      cells,
      // Asked of the picture itself: rows are laid out again when the width changes, which may be after it has loaded.
      getAspect: (j) => naturalAspect(extras[j].img),
      getCrop: (j) => extra(j).crop,
      getFocus: (j) => extra(j).focus,
      getCaption: (j) => extra(j).caption,
      captions,
      initialWidth: Math.floor(grid.clientWidth) || undefined,
    });
  }

  content.querySelectorAll<HTMLElement>(":scope > p").forEach(tidyParagraph);
  return gallery;
}

/** Where a collage finds the layouts and settings to draw with, asked at every draw. */
interface CollageSource { templates: () => Template[]; settings: () => PatchworkSettings }

/**
 * The one owner of a collage's drawing: it remembers what the callout was last drawn from, and draws it
 * again when that changed, whoever asks. It asks by itself when a picture in the callout loads, when
 * Obsidian adds a picture to an embed, and when the callout comes into the page. The last one matters
 * because Obsidian draws a callout before it puts it in the page and keeps callouts that scroll out of it:
 * whether it is in an editor, and in a note that is turned off, is only known once it is back.
 *
 * An owner is held only by its callout and Obsidian's record of it, so one whose callout is thrown away goes
 * too, even where Obsidian does not say so (an embedded note's sections drawn again).
 */
class CollageOwner {
  released = false;
  private key: string | null = null;
  private extras: Mounted | null = null;
  private frame: { win: Window; id: number } | null = null;
  /** The window the observers belong to: a callout can move to a popout window and back. */
  private win: Window | null = null;
  private arrival: ResizeObserver | null = null;
  private embeds: MutationObserver | null = null;
  private settled = false;
  private unfollow: () => void;

  constructor(private callout: HTMLElement, private source: CollageSource) {
    // Loads do not bubble, so this listens on the way down. It covers every picture the callout ever holds.
    callout.addEventListener("load", this.loaded, true);
    const content = this.content();
    if (content) numberPictures(callout, content);
    this.watch();
    // Come into another window's page, it is drawn, and watched, from there.
    this.unfollow = callout.onWindowMigrated(this.schedule);
  }

  /** Draw on the next frame, once however many ask. */
  schedule = (): void => {
    if (this.released) return;
    const win = windowOf(this.callout);
    if (this.frame?.win === win) return;
    this.cancelFrame();
    this.frame = { win, id: win.requestAnimationFrame(() => { this.frame = null; this.draw(); }) };
  };

  private loaded = (e: Event): void => { if (isOwn(this.callout, e.target as Element)) this.schedule(); };

  /** Draw now, if anything the collage is drawn from changed since the last draw. */
  draw(): void {
    if (this.released) return;
    this.cancelFrame();
    this.watch();
    try {
      this.render();
    } catch (e) {
      console.warn("Patchwork: collage render failed, leaving default rendering", e);
    }
  }

  /** Let go of everything. The callout keeps how it is drawn. */
  release(): void {
    if (this.released) return;
    this.released = true;
    this.callout.removeEventListener("load", this.loaded, true);
    this.unfollow();
    this.cancelFrame();
    this.unwatch();
    this.forget();
  }

  private render(): void {
    const { callout } = this;
    // Live Preview wraps a callout in a block of its own, with a hover outline and an edit button: mark a
    // collage's, so styles.css can leave both off. The block exists only once the callout is in the page,
    // so it is marked here, on every draw, and not when the callout is first found. The block is its outermost
    // callout's: one around the collage, or around a note that holds it, keeps its outline and button.
    const around = callout.parentElement?.closest(".callout, .internal-embed, .cm-embed-block");
    if (around?.matches(".cm-embed-block")) around.classList.add("patchwork-collage-block");
    const parsed = parseCalloutType(callout.getAttribute("data-callout") ?? "");
    const content = this.content();
    if (!parsed || !content) return;
    // A note with patchwork: false (its editor or Reading view section is marked) shows plain callouts.
    if (callout.closest(`.${NOTE_OFF_CLASS}`)) { this.forget(); unrenderCollage(callout, content); return; }
    hideStrayHeaders(content);
    const items = collectItems(content);
    if (items.length === 0) return;
    if (!this.settled && collageSettled(content)) { this.settled = true; this.embeds?.disconnect(); }

    const inputs = collageInputs(readCollage(callout, parsed.templateId, items), this.source.templates(), this.source.settings());
    const key = collageKey(inputs);
    // Without a template there is no grid to look for. Drawing it again each time would answer the changes
    // it makes itself, for as long as an embed that never gets a picture (a video) keeps it waiting.
    if (this.key === key && (!inputs.geometry.template || content.querySelector(":scope > .patchwork-collage"))) return;
    this.forget();
    this.key = key;
    this.extras = drawCollage(callout, content, items, inputs);
  }

  private content(): HTMLElement | null { return this.callout.querySelector<HTMLElement>(":scope > .callout-content"); }

  /** Drop the last draw, so the next one draws whatever has changed. */
  private forget(): void {
    this.key = null;
    this.extras?.dispose();
    this.extras = null;
  }

  /** Observe from the window the callout is in now: a window's observers and frames stop when it closes. */
  private watch(): void {
    const win = windowOf(this.callout);
    if (this.win === win) return;
    this.unwatch();
    this.win = win;
    // Reports when the callout comes into the page, and at every new width, where a draw finds nothing changed.
    this.arrival = new win.ResizeObserver(() => { if (this.callout.isConnected) this.schedule(); });
    this.arrival.observe(this.callout);
    const content = this.content();
    if (this.settled || !content) return;
    this.embeds = new win.MutationObserver((changes) => { if (changes.some((c) => isOwn(content, c.target as Element))) this.schedule(); });
    this.embeds.observe(content, { childList: true, subtree: true });
  }

  private unwatch(): void {
    this.arrival?.disconnect();
    this.embeds?.disconnect();
    this.win = this.arrival = this.embeds = null;
  }

  private cancelFrame(): void {
    this.frame?.win.cancelAnimationFrame(this.frame.id);
    this.frame = null;
  }
}

/** Every collage Patchwork draws, each with its one owner. */
export class Collages {
  private owners = new WeakMap<HTMLElement, CollageOwner>();
  /** The same owners, to release them all; weakly held, so a callout that is gone is not kept for this. */
  private all = new Set<WeakRef<CollageOwner>>();
  private disposed = false;
  private source: CollageSource;

  constructor(templates: () => Template[], settings: () => PatchworkSettings) {
    this.source = { templates, settings };
  }

  /** Draw a callout as a collage and keep it up to date. Returns what to call when Obsidian discards it. */
  attach(callout: HTMLElement): () => void {
    const owner = this.ownerOf(callout);
    owner.schedule();
    return () => {
      owner.release();
      if (this.owners.get(callout) === owner) this.owners.delete(callout);
    };
  }

  /**
   * Bring the collages on the page inside `root` up to date: when Patchwork loads, after a setting changed, and
   * when a note is turned off or on. The first gives an owner to collages an earlier copy drew where nothing
   * draws them again (another plugin's view). A collage out of the page that has its owner is brought up to
   * date when it comes back.
   */
  redrawIn(root: ParentNode): void { this.found(root).forEach((callout) => this.ownerOf(callout).draw()); }

  /**
   * Take over the collages on the page inside `root` that have no owner: those drawn without Patchwork, or by
   * a copy before a reload, whose toolbars call nothing. Nothing watches such a collage while it is out of
   * the page, so `main.ts` asks again whenever one may have come back. That is as often as every key typed,
   * so collages with an owner, which look after themselves, are left alone.
   */
  takeOverIn(root: ParentNode): void {
    this.found(root).forEach((callout) => { if (!this.owners.has(callout)) this.ownerOf(callout).draw(); });
  }

  private found(root: ParentNode): HTMLElement[] {
    if (this.disposed || this.source.templates().length === 0) return []; // templates not loaded yet: redrawing would undo the grid
    return Array.from(root.querySelectorAll<HTMLElement>(`.callout.patchwork-collage-callout, ${EDITOR} ${COLLAGE_CALLOUT}`));
  }

  /** Release every collage, on the page or kept out of it, when Patchwork unloads. */
  dispose(): void {
    this.disposed = true;
    this.all.forEach((ref) => ref.deref()?.release());
    this.all.clear();
  }

  private ownerOf(callout: HTMLElement): CollageOwner {
    const known = this.owners.get(callout);
    if (known) return known;
    this.all.forEach((ref) => { if (ref.deref()?.released ?? true) this.all.delete(ref); });
    const owner = new CollageOwner(callout, this.source);
    this.owners.set(callout, owner);
    this.all.add(new WeakRef(owner));
    return owner;
  }
}
