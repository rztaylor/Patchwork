// DOM side of collage rendering. Works on the callout element Obsidian has already rendered
// (same structure in Reading view and Live Preview): it moves the existing embed elements
// into a CSS grid built from template data. Images are never cloned or re-fetched.
import { cropAspect } from "../core/params";
import { NOTE_OFF_CLASS } from "../core/noteSettings";
import { parseCalloutType, startsWithCollageHeader } from "../core/header";
import { focusToPosition, type Point } from "../core/focus";
import { inNoteOrder } from "../core/zoom";
import { frameValues } from "../core/frame";
import { parseCollageMetadata, type CollageOverrides } from "../core/overrides";
import { bandCells, cellArea, collageGeometry, gridAreas, templateBands, type CollageGeometry, type Template } from "../core/templates";
import { refFromCollage, requestEdit, requestSettings, revealSource } from "../ui/editBridge";
import { createToolbar } from "../ui/toolbar";
import { gallerySettings, type CollageCaptions, type GallerySettings, type PatchworkSettings } from "../core/settings";
import { addCellCaption, makeOpenable, mountRows, type Mounted } from "../gallery/layout";
import { COLLAGE_CALLOUT, EMBED, embedCaption, embedHost, embedName, embedParams, MEDIA_EMBEDS, naturalAspect, notePlace } from "../gallery/embeds";


interface Item { host: HTMLElement; img: HTMLImageElement }

const watched = new WeakSet<HTMLImageElement>();
const lastKey = new WeakMap<HTMLElement, string>();
/** The gallery of images past a collage's ninth, so it can be torn down when the collage redraws. */
const extrasMounted = new WeakMap<HTMLElement, Mounted>();

function collectItems(content: HTMLElement): Item[] {
  const items: Item[] = [];
  content.querySelectorAll("img").forEach((img) => {
    const host = embedHost(img);
    if (!items.some((i) => i.host === host)) items.push({ host, img });
  });
  // On a redraw the pictures are already in the grid, band by band, which is not always note order:
  // each cell keeps its place in the note.
  return inNoteOrder(items, ({ host }) => notePlace(host));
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

/** True once every embed in the callout has an image (Reading view creates them asynchronously). */
export function collageSettled(callout: HTMLElement): boolean {
  const content = callout.querySelector(":scope > .callout-content");
  if (!content) return false;
  const embeds = content.querySelectorAll(MEDIA_EMBEDS);
  return embeds.length === content.querySelectorAll(`span${EMBED} img`).length && content.querySelector("img") !== null;
}

/**
 * Put a drawn collage back as Obsidian draws a callout: its pictures stacked in order, in one paragraph
 * as the note's lines make them. Used when its note turns Patchwork off (`patchwork: false`).
 */
function unrenderCollage(callout: HTMLElement, content: HTMLElement): void {
  lastKey.delete(callout);
  if (!callout.classList.contains("patchwork-collage-callout")) return;
  callout.classList.remove("patchwork-collage-callout");
  const items = collectItems(content);
  extrasMounted.get(callout)?.dispose();
  extrasMounted.delete(callout);
  content.querySelectorAll(":scope > .patchwork-collage, :scope > .patchwork-extras").forEach((n) => n.remove());
  if (items.length === 0) return;
  const p = createEl("p");
  items.forEach(({ host, img }, i) => {
    img.style.removeProperty("object-position");
    if (i > 0) p.append(createEl("br"));
    p.append(host);
  });
  content.prepend(p);
}

/** One picture of a collage, as it is drawn. */
interface PictureInputs {
  /** Shape (width / height); NaN until the picture has loaded. */
  aspect: number;
  focus?: Point;
  /** Shape forced on its cell where it is shown in the gallery after the collage. */
  crop?: number;
  caption?: string;
  /** Its name for screen readers. */
  name: string;
}

/**
 * Everything a collage is drawn from. `renderCollage` draws again when this object, as text, differs from
 * the last draw's, and `drawCollage` is given nothing else to read the header or the settings from, so
 * whatever the drawing depends on is in the key: add to it here, never beside it.
 */
interface CollageInputs {
  /** The layout the header names (null for Auto), also shown in the badge when another is used. */
  templateId: string | null;
  /** This collage's own settings (callout metadata), which win over the plugin defaults. */
  own: CollageOverrides;
  /** The template in use, the overall shape and each cell's shape, after the height setting. */
  geometry: CollageGeometry;
  inEditor: boolean;
  captions: CollageCaptions;
  /** Pictures open the lightbox from the keyboard (Reading view, with the lightbox on). */
  openable: boolean;
  pictures: PictureInputs[];
  /** Settings of the gallery that shows the pictures past the template's last cell; null when there are none. */
  extras: GallerySettings | null;
}

function collageInputs(callout: HTMLElement, templateId: string | null, items: Item[], templates: Template[], settings: PatchworkSettings): CollageInputs {
  const own = parseCollageMetadata(callout.getAttribute("data-callout-metadata") ?? "");
  const pictures = items.map(({ host, img }): PictureInputs => {
    const params = embedParams(host);
    return { aspect: naturalAspect(img), focus: params.focus, crop: cropAspect(params.crop), caption: embedCaption(host), name: embedName(host) };
  });
  // Auto picks the overall shape that crops these images least; an explicit template keeps its own.
  // The height multiplier (the collage's own, else the plugin default) then scales the height.
  const geometry = collageGeometry(templateId, pictures.map((p) => p.aspect), templates, own, settings.collageHeight);
  const inEditor = !!callout.closest(".cm-editor");
  return {
    templateId,
    own,
    geometry,
    inEditor,
    captions: own.captions ?? settings.collageCaptions,
    openable: !inEditor && settings.lightbox,
    pictures,
    extras: geometry.template && items.length > geometry.template.count ? gallerySettings(settings) : null,
  };
}

/**
 * Build or rebuild the collage layout inside one callout element.
 * Safe to call repeatedly; it only rebuilds when something it is drawn from changed.
 */
export function renderCollage(callout: HTMLElement, templates: Template[], onNeedsRerender: () => void, getSettings: () => PatchworkSettings): void {
  try {
    // Live Preview wraps a callout in a block of its own, with a hover outline and an edit button: mark a
    // collage's, so styles.css can leave both off. The block exists only once the callout is in the page,
    // so it is marked here, on every draw, and not when the callout is first found.
    callout.closest(".cm-embed-block")?.classList.add("patchwork-collage-block");
    const parsed = parseCalloutType(callout.getAttribute("data-callout") ?? "");
    const content = callout.querySelector<HTMLElement>(":scope > .callout-content");
    if (!parsed || !content) return;
    // A note with patchwork: false (its editor or Reading view section is marked) shows plain callouts.
    if (callout.closest(`.${NOTE_OFF_CLASS}`)) { unrenderCollage(callout, content); return; }
    hideStrayHeaders(content);
    const items = collectItems(content);
    if (items.length === 0) return;

    items.forEach(({ img }) => {
      if (watched.has(img)) return;
      watched.add(img);
      if (!img.complete || img.naturalWidth === 0) img.addEventListener("load", onNeedsRerender, { once: true });
    });

    const inputs = collageInputs(callout, parsed.templateId, items, templates, getSettings());
    const key = JSON.stringify(inputs);
    if (lastKey.get(callout) === key && content.querySelector(":scope > .patchwork-collage")) return;
    lastKey.set(callout, key);
    drawCollage(callout, content, items, inputs);
  } catch (e) {
    console.warn("Patchwork: collage render failed, leaving default rendering", e);
  }
}

/** Draw a collage from its inputs, moving its pictures (`items`, in note order) into the grid. */
function drawCollage(callout: HTMLElement, content: HTMLElement, items: Item[], d: CollageInputs): void {
  const { own, geometry, captions, pictures } = d;
  callout.classList.add("patchwork-collage-callout");
  extrasMounted.get(callout)?.dispose();
  content.querySelectorAll(":scope > .patchwork-collage, :scope > .patchwork-extras").forEach((n) => n.remove());
  const t = geometry.template;
  if (!t) {
    // Fewer than 2 images (or no templates yet): leave the plain stack, putting back any pictures the
    // removed grid held, so they are never lost.
    items.forEach(({ host }) => { if (!host.isConnected || !content.contains(host)) content.append(host); });
    return;
  }

  const grid = createDiv();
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
    const band = createDiv();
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
    const cell = createDiv();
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
    onEdit: () => { const ref = refFromCollage(callout); if (ref) requestEdit(ref); },
    onSource: () => { const ref = refFromCollage(callout); if (ref) revealSource(ref); },
    onSettings: (anchor) => { const ref = refFromCollage(callout); requestSettings({ anchor, kind: "collage", view: ref?.view, pos: ref?.pos, blockEl: grid }); },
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
  if (d.extras) {
    const extras = items.slice(t.count);
    const extra = (j: number) => pictures[t.count + j];
    const wrap = createDiv();
    wrap.className = "patchwork-gallery patchwork-extras";
    const cells = extras.map(({ host }, j) => {
      const cell = createDiv();
      cell.className = "patchwork-cell";
      cell.dataset.patchworkIndex = String(t.count + j);
      cell.appendChild(host);
      if (d.openable) makeOpenable(cell, extra(j).name);
      return cell;
    });
    grid.after(wrap);
    extrasMounted.set(callout, mountRows(wrap, {
      settings: d.extras,
      cells,
      // Asked of the picture itself: rows are laid out again when the width changes, which may be after it has loaded.
      getAspect: (j) => naturalAspect(extras[j].img),
      getCrop: (j) => extra(j).crop,
      getFocus: (j) => extra(j).focus,
      getCaption: (j) => extra(j).caption,
      captions,
      initialWidth: Math.floor(grid.clientWidth) || undefined,
    }));
  }

  // Remove paragraphs that only held the embeds we moved (leftover <br>s).
  content.querySelectorAll(":scope > p").forEach((p) => {
    if (!p.querySelector("img") && !(p.textContent ?? "").trim()) p.remove();
  });
}

const refreshers = new Set<() => void>();

/**
 * Re-render every attached collage (after a setting changed). Live Preview collages can lose their refresher
 * once Obsidian unloads the callout's render child, so collages already drawn in `docs` are redrawn too.
 */
export function refreshAllCollages(docs: Iterable<Document> = [], templates: Template[] = [], getSettings?: () => PatchworkSettings): void {
  refreshers.forEach((fn) => fn());
  if (!getSettings) return;
  for (const doc of docs) redrawCollagesIn(doc, templates, getSettings);
}

/**
 * Redraw the collages inside `root`. A collage this copy of the plugin has not drawn is rebuilt, so one
 * drawn before a reload gets a toolbar wired to the plugin now running. One put back as a plain callout
 * when its note turned Patchwork off is drawn again once the note is back on, and one whose note is now
 * off is put back.
 */
export function redrawCollagesIn(root: ParentNode, templates: Template[], getSettings: () => PatchworkSettings): void {
  if (templates.length === 0) return; // templates not loaded yet: redrawing would undo the grid
  root.querySelectorAll<HTMLElement>(`.callout.patchwork-collage-callout, .cm-editor ${COLLAGE_CALLOUT}`).forEach((callout) => {
    renderCollage(callout, templates, () => {}, getSettings);
  });
}

/**
 * Keep a collage up to date: render now, again when images load, and (until the embeds have
 * all appeared) when Obsidian adds them. Returns a function that stops observing.
 */
export function attachCollage(callout: HTMLElement, templates: Template[], getSettings: () => PatchworkSettings): () => void {
  let raf = 0;
  let stopped = false;
  const run = () => {
    raf = 0;
    if (stopped) return;
    renderCollage(callout, templates, schedule, getSettings);
    if (collageSettled(callout)) stopObserver();
  };
  const schedule = () => { if (!raf && !stopped) raf = window.requestAnimationFrame(run); };

  const content = callout.querySelector(":scope > .callout-content");
  const mo = content ? new MutationObserver(schedule) : null;
  const stopObserver = () => mo?.disconnect();
  if (content) mo!.observe(content, { childList: true, subtree: true });
  const timeout = window.setTimeout(stopObserver, 5000);
  refreshers.add(schedule);
  schedule();
  return () => { refreshers.delete(schedule); extrasMounted.get(callout)?.dispose(); stopped = true; stopObserver(); window.clearTimeout(timeout); if (raf) window.cancelAnimationFrame(raf); };
}
