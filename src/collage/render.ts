// DOM side of collage rendering. Works on the callout element Obsidian has already rendered
// (same structure in Reading view and Live Preview): it moves the existing embed elements
// into a CSS grid built from template data. Images are never cloned or re-fetched.
import { NOTE_OFF_CLASS, cropAspect, parseAlt, parseCalloutType } from "../core/params";
import { focusToPosition } from "../core/focus";
import { noteCaption } from "../core/caption";
import { frameValues } from "../core/frame";
import { formatCollageMetadata, parseCollageMetadata } from "../core/overrides";
import { cellAspects, collageAspect, resolveTemplate, templateBands, type Template } from "../core/templates";
import { refFromCollage, requestEdit, requestSettings, revealSource } from "../ui/editBridge";
import { createToolbar } from "../ui/toolbar";
import type { PatchworkSettings } from "../core/settings";
import { addCellCaption, makeOpenable, mountRows, type Mounted } from "../gallery/layout";
import { pictureName } from "../core/keyboard";

const FALLBACK_ASPECT = 1.5;
const LETTERS = "abcdefghi";

interface Item { host: HTMLElement; img: HTMLImageElement }

const watched = new WeakSet<HTMLImageElement>();
const lastKey = new WeakMap<HTMLElement, string>();
/** The gallery of images past a collage's ninth, so it can be torn down when the collage redraws. */
const extrasMounted = new WeakMap<HTMLElement, Mounted>();

function collectItems(content: HTMLElement): Item[] {
  const items: Item[] = [];
  content.querySelectorAll("img").forEach((img) => {
    const host = (img.closest("span.internal-embed") as HTMLElement | null) ?? img;
    if (!items.some((i) => i.host === host)) items.push({ host, img });
  });
  return items;
}

/**
 * Two collages joined by deleting the blank line between them leave the second header inside the
 * first as plain text ("[!collage-3b]"). Blank it out so the page shows one collage; the editor
 * dialog removes the line from the note.
 */
const STRAY_HEADER = /^\s*\[!collage(?:-[a-z0-9_-]+)?(?:\|[^\]]*)?\][+-]?/i;
function hideStrayHeaders(content: HTMLElement): void {
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const hits: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (STRAY_HEADER.test(n.textContent ?? "")) hits.push(n as Text);
  hits.forEach((t) => { t.textContent = ""; });
}

function aspectOf(img: HTMLImageElement): number {
  return img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : NaN;
}

/** True once every embed in the callout has an image (Reading view creates them asynchronously). */
export function collageSettled(callout: HTMLElement): boolean {
  const content = callout.querySelector(":scope > .callout-content");
  if (!content) return false;
  const embeds = content.querySelectorAll("span.internal-embed.image-embed, span.internal-embed.media-embed");
  return embeds.length === content.querySelectorAll("span.internal-embed img").length && content.querySelector("img") !== null;
}

/**
 * Put a drawn collage back as Obsidian draws a callout: its pictures stacked in order, in one paragraph
 * as the note's lines make them. Used when its note turns Patchwork off (`patchwork: false`).
 */
function unrenderCollage(callout: HTMLElement, content: HTMLElement): void {
  lastKey.delete(callout);
  if (!callout.classList.contains("pthwk-collage-callout")) return;
  callout.classList.remove("pthwk-collage-callout");
  const items = collectItems(content);
  extrasMounted.get(callout)?.dispose();
  extrasMounted.delete(callout);
  content.querySelectorAll(":scope > .pthwk-collage, :scope > .pthwk-extras").forEach((n) => n.remove());
  if (items.length === 0) return;
  const p = document.createElement("p");
  items.forEach(({ host, img }, i) => {
    img.style.objectPosition = "";
    if (i > 0) p.append(document.createElement("br"));
    p.append(host);
  });
  content.prepend(p);
}

/**
 * Build or rebuild the collage layout inside one callout element.
 * Safe to call repeatedly; it only rebuilds when the images or their shapes changed.
 */
export function renderCollage(callout: HTMLElement, templates: Template[], onNeedsRerender: () => void, getSettings: () => PatchworkSettings): void {
  try {
    const parsed = parseCalloutType(callout.getAttribute("data-callout") ?? "");
    const content = callout.querySelector(":scope > .callout-content") as HTMLElement | null;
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

    const aspects = items.map(({ img }) => aspectOf(img));
    // This collage's own settings (callout metadata) win over the plugin defaults.
    const own = parseCollageMetadata(callout.getAttribute("data-callout-metadata") ?? "");
    const settings = getSettings();
    const heightMultiplier = own.height ?? settings.collageHeight;
    const resolved = resolveTemplate(parsed.templateId, aspects.map((a) => (Number.isFinite(a) ? a : FALLBACK_ASPECT)), templates, own.aspect);
    const inEditor = !!callout.closest(".cm-editor");
    const captions = own.captions ?? settings.collageCaptions;
    const key = [resolved.template?.id ?? "none", resolved.mismatch, inEditor, heightMultiplier, captions, formatCollageMetadata(own), items.length, ...aspects.map((a) => a.toFixed(3))].join("|");
    if (lastKey.get(callout) === key && content.querySelector(":scope > .pthwk-collage")) return;
    lastKey.set(callout, key);

    callout.classList.add("pthwk-collage-callout");
    extrasMounted.get(callout)?.dispose();
    content.querySelectorAll(":scope > .pthwk-collage, :scope > .pthwk-extras").forEach((n) => n.remove());
    const t = resolved.template;
    if (!t) {
      // Fewer than 2 images (or no templates yet): leave the plain stack, putting back any pictures the
      // removed grid held, so they are never lost.
      items.forEach(({ host }) => { if (!host.isConnected || !content.contains(host)) content.append(host); });
      return;
    }

    const grid = document.createElement("div");
    grid.className = "pthwk-collage";
    grid.dataset.template = t.id;
    grid.classList.toggle("pthwk-captions-overlay", captions === "overlay");
    // Gap and corner radius default to the plugin-wide values (CSS variables on the page); a collage
    // that sets its own overrides them for itself only.
    if (own.gap !== undefined) grid.style.setProperty("--pthwk-collage-gap", `${own.gap}px`);
    if (own.radius !== undefined) grid.style.setProperty("--pthwk-collage-radius", `${own.radius}px`);
    // A collage's own frame or colour: whichever it does not set still follows the default.
    if (own.frame !== undefined) {
      const f = frameValues(own.frame, "auto");
      grid.style.setProperty("--pthwk-collage-frame-width", f.width);
      grid.style.setProperty("--pthwk-collage-frame-edge", f.edge);
    }
    if (own.frameColor !== undefined) grid.style.setProperty("--pthwk-collage-frame-color", frameValues("none", own.frameColor).color);
    // Auto picks the overall shape that crops these images least; an explicit template keeps its own.
    // The height multiplier (the collage's own, else the plugin default) then scales the height.
    const shape = collageAspect(resolved, heightMultiplier) ?? undefined;
    grid.dataset.baseAspect = String(collageAspect(resolved, 1));
    grid.style.aspectRatio = String(shape);
    // Print styles size each band from the shape, so they need it as a variable too. (The settings
    // popover's live Height preview sets only aspect-ratio; the note is re-rendered when it saves.)
    if (shape) grid.style.setProperty("--pthwk-aspect", String(shape));
    // The grid is drawn as stacked bands, split wherever no picture spans the line (see styles.css).
    // On screen they add up to the same grid; in print a page may break between bands, never
    // through a picture.
    const bands = templateBands(t);
    grid.style.setProperty("--pthwk-row-gaps", String(bands.reduce((n, b) => n + b.tracks, 0) - 1));
    const bandFor = new Map<string, HTMLElement>();
    for (const b of bands) {
      const band = document.createElement("div");
      band.className = "pthwk-collage-band";
      band.style.setProperty("--pthwk-share", String(b.share));
      band.style.setProperty("--pthwk-tracks", String(b.tracks));
      band.style.gridTemplateColumns = t.columns;
      band.style.gridTemplateRows = b.rows;
      band.style.gridTemplateAreas = b.areas.map((a) => `'${a}'`).join(" ");
      for (const l of b.areas.join(" ").split(/\s+/)) bandFor.set(l, band);
      grid.appendChild(band);
    }

    items.slice(0, t.count).forEach(({ host, img }, i) => {
      const cell = document.createElement("div");
      cell.className = "pthwk-collage-cell";
      cell.style.gridArea = LETTERS[i];
      // The focal point is converted per cell from the image's and the cell's shapes. Until the image
      // has loaded its shape is unknown (it re-renders on load), so it stays centred.
      const params = parseAlt(host.getAttribute("alt") ?? img.alt ?? "");
      const focus = params.focus;
      if (focus && Number.isFinite(aspects[i])) {
        const pos = focusToPosition(focus, aspects[i], cellAspects(t, shape)[i]);
        img.style.objectPosition = `${pos.x}% ${pos.y}%`;
      } else img.style.objectPosition = "";
      cell.appendChild(host);
      if (captions === "overlay") addCellCaption(cell, noteCaption(host.getAttribute("alt") ?? img.alt));
      if (!inEditor && settings.lightbox) makeOpenable(cell, pictureName(host.getAttribute("alt"), host.getAttribute("src") ?? img.src));
      bandFor.get(LETTERS[i])!.appendChild(cell);
    });

    // Toolbar: always built, shown by CSS only inside the editor (Reading view stays read-only).
    grid.appendChild(createToolbar({
      onEdit: () => { const ref = refFromCollage(callout); if (ref) requestEdit(ref); },
      onSource: () => { const ref = refFromCollage(callout); if (ref) revealSource(ref); },
      onSettings: (anchor) => { const ref = refFromCollage(callout); requestSettings({ anchor, kind: "collage", view: ref?.view, pos: ref?.pos, blockEl: grid }); },
    }));

    if (resolved.mismatch && inEditor) {
      const badge = document.createElement("div");
      badge.className = "pthwk-badge";
      badge.textContent = `${items.length} images, template "${parsed.templateId}" has ${items.length === t.count ? "a different count" : "fewer or more cells"}: using ${t.id}`;
      grid.appendChild(badge);
    }
    content.prepend(grid);

    // A collage holds up to 9 images. Any after the ninth are shown as a gallery straight after it,
    // so nothing is hidden (to split them into collages of their own, use the editor).
    if (items.length > t.count) {
      const extras = items.slice(t.count);
      const wrap = document.createElement("div");
      wrap.className = "pthwk-gallery pthwk-extras";
      const cells = extras.map(({ host, img }) => {
        const cell = document.createElement("div");
        cell.className = "pthwk-cell";
        cell.appendChild(host);
        if (!inEditor && settings.lightbox) makeOpenable(cell, pictureName(host.getAttribute("alt"), host.getAttribute("src") ?? img.src));
        return cell;
      });
      grid.after(wrap);
      extrasMounted.set(callout, mountRows(wrap, {
        settings,
        cells,
        getAspect: (i) => aspectOf(extras[i].img),
        getCrop: (i) => cropAspect(parseAlt(extras[i].host.getAttribute("alt") ?? extras[i].img.alt ?? "").crop),
        getFocus: (i) => parseAlt(extras[i].host.getAttribute("alt") ?? extras[i].img.alt ?? "").focus,
        getCaption: (i) => noteCaption(extras[i].host.getAttribute("alt") ?? extras[i].img.alt),
        captions,
        initialWidth: Math.floor(grid.clientWidth) || undefined,
      }));
    }

    // Remove paragraphs that only held the embeds we moved (leftover <br>s).
    content.querySelectorAll(":scope > p").forEach((p) => {
      if (!p.querySelector("img") && !(p.textContent ?? "").trim()) p.remove();
    });
  } catch (e) {
    console.warn("Patchwork: collage render failed, leaving default rendering", e);
  }
}

/**
 * Keep a collage up to date: render now, again when images load, and (until the embeds have
 * all appeared) when Obsidian adds them. Returns a function that stops observing.
 */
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
  root.querySelectorAll<HTMLElement>('.callout.pthwk-collage-callout, .cm-editor .callout[data-callout^="collage"]').forEach((callout) => {
    renderCollage(callout, templates, () => {}, getSettings);
  });
}

export function attachCollage(callout: HTMLElement, templates: Template[], getSettings: () => PatchworkSettings): () => void {
  let raf = 0;
  let stopped = false;
  const run = () => {
    raf = 0;
    if (stopped) return;
    renderCollage(callout, templates, schedule, getSettings);
    if (collageSettled(callout)) stopObserver();
  };
  const schedule = () => { if (!raf && !stopped) raf = requestAnimationFrame(run); };

  const content = callout.querySelector(":scope > .callout-content");
  const mo = content ? new MutationObserver(schedule) : null;
  const stopObserver = () => mo?.disconnect();
  if (content) mo!.observe(content, { childList: true, subtree: true });
  const timeout = window.setTimeout(stopObserver, 5000);
  refreshers.add(schedule);
  schedule();
  return () => { refreshers.delete(schedule); extrasMounted.get(callout)?.dispose(); stopped = true; stopObserver(); window.clearTimeout(timeout); if (raf) cancelAnimationFrame(raf); };
}
