// Floating, centring, cropping or captioning a picture on screen and on paper. A floated picture is styled only while its column leaves a
// readable line beside it (core/float.ts); otherwise it is left exactly as Obsidian draws it. One
// ResizeObserver per window re-decides as columns change width (window resize, phone rotation, print).
// A Reading view is marked while it holds a floated picture, so the CSS can end text wraps there without :has.
import { cropPosition, floatFits, type SingleCaption, type SingleCrop } from "../core/float";
import { imageIn, naturalAspect } from "../gallery/embeds";
import { windowOf } from "../dom";

export interface FloatSpec {
  side: "left" | "right";
  /** Percent of the column. */
  width: number;
  /** Corner radius in px (the gallery's). */
  radius: number;
}

interface Entry { spec: FloatSpec; host: HTMLElement; /** What was last drawn, so an unchanged picture is not written again. */ drawn?: string }

const entries = new WeakMap<HTMLElement, Entry>();
/** Floated pictures by the element whose width is their column. */
const byHost = new Map<HTMLElement, Set<HTMLElement>>();
const observers = new WeakMap<Window, ResizeObserver>();
/** The observer watching each column: that of the window the column was in when a picture was last floated in it. */
const watching = new WeakMap<HTMLElement, ResizeObserver>();

function observerFor(win: Window & typeof globalThis): ResizeObserver {
  let ro = observers.get(win);
  if (!ro) {
    ro = new win.ResizeObserver((records) => {
      for (const r of records) byHost.get(r.target as HTMLElement)?.forEach(decide);
    });
    observers.set(win, ro);
  }
  return ro;
}

/** Watch a column's width from the window it is in, no longer from one it has left. */
function watch(host: HTMLElement): void {
  const ro = observerFor(windowOf(host));
  if (watching.get(host) === ro) return;
  unwatch(host);
  watching.set(host, ro);
  ro.observe(host);
}

function unwatch(host: HTMLElement): void {
  watching.get(host)?.unobserve(host);
  watching.delete(host);
}

const READING_VIEW = ".markdown-preview-view";
/** On a Reading view while a floated picture is in it: styles.css ends text wraps only in such views. */
const VIEW_CLASS = "patchwork-has-float";
/** The Reading views a floated picture was last seen in: its note's, and those of notes that embed it. */
const viewsOf = new WeakMap<HTMLElement, HTMLElement[]>();
/** Views to look at again, once for all the pictures that changed together. */
const stale = new Set<HTMLElement>();

/**
 * Note that a picture started or stopped floating, or came into or left the page, so the Reading views
 * around it are marked exactly while they hold a floated picture. A section is built before it is in
 * the page and taken out while scrolled away, and the observer calls `decide` at both moments. The
 * views are checked after the caller has set the picture's classes, and before the next paint. Live
 * Preview has no such view, so nothing is marked there.
 */
function markViews(el: HTMLElement, floated: boolean): void {
  const now: HTMLElement[] = [];
  if (floated && el.isConnected) for (let v = el.closest<HTMLElement>(READING_VIEW); v; v = v.parentElement?.closest<HTMLElement>(READING_VIEW) ?? null) now.push(v);
  const before = viewsOf.get(el);
  if (!before && now.length === 0) return;
  if (stale.size === 0) queueMicrotask(() => {
    for (const v of stale) v.toggleClass(VIEW_CLASS, v.querySelector(".patchwork-float") !== null);
    stale.clear();
  });
  before?.forEach((v) => stale.add(v));
  now.forEach((v) => stale.add(v));
  if (now.length) viewsOf.set(el, now); else viewsOf.delete(el);
}

/** The width text can use inside `host`: its content box. */
function columnWidth(host: HTMLElement): number {
  const cs = getComputedStyle(host);
  return host.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
}

/** Float or not, for the column the picture is in now. Returns true when the picture changed. */
function decide(el: HTMLElement): boolean {
  const entry = entries.get(el);
  if (!entry) return false;
  const { spec, host } = entry;
  const width = columnWidth(host);
  const em = parseFloat(getComputedStyle(host).fontSize) || 16;
  // Not laid out yet (a Reading view section is built before it is attached): assume a normal column,
  // so the first paint is already right on a desktop; the observer corrects it once there is a width.
  const fits = width > 0 ? floatFits(width, spec.width, em) : true;
  const drawn = fits ? `${spec.side} ${spec.width} ${spec.radius}` : "off";
  // Also when nothing changed: the observer calls this as a section comes into the page, which is when its view can be found.
  markViews(el, fits);
  if (entry.drawn === drawn) return false;
  entry.drawn = drawn;
  el.toggleClass("patchwork-float", fits);
  el.toggleClass("patchwork-float-left", fits && spec.side === "left");
  el.toggleClass("patchwork-float-right", fits && spec.side === "right");
  if (fits) {
    el.style.setProperty("--patchwork-float-width", `${spec.width}%`);
    el.style.setProperty("--patchwork-float-radius", `${spec.radius}px`);
  } else {
    el.style.removeProperty("--patchwork-float-width");
    el.style.removeProperty("--patchwork-float-radius");
  }
  return true;
}

/**
 * Float `el`, a picture whose column is `host`. Calling it again updates the picture, and is needed once
 * the column is in another window. Returns true when the picture changed on screen.
 */
export function setFloat(el: HTMLElement, spec: FloatSpec, host: HTMLElement): boolean {
  const prev = entries.get(el);
  if (prev && prev.host !== host) byHost.get(prev.host)?.delete(el);
  entries.set(el, { spec, host, drawn: prev?.host === host ? prev.drawn : undefined });
  el.dataset.patchworkFloat = spec.side;
  let set = byHost.get(host);
  if (!set) {
    set = new Set();
    byHost.set(host, set);
  }
  set.add(el);
  watch(host);
  return decide(el);
}

/** Put a picture back as Obsidian drew it. */
export function clearFloat(el: HTMLElement): void {
  const entry = entries.get(el);
  entries.delete(el);
  markViews(el, false);
  el.removeClasses(["patchwork-float", "patchwork-float-left", "patchwork-float-right"]);
  el.style.removeProperty("--patchwork-float-width");
  el.style.removeProperty("--patchwork-float-radius");
  delete el.dataset.patchworkFloat;
  if (!entry) return;
  const set = byHost.get(entry.host);
  set?.delete(el);
  if (set && set.size === 0) release(entry.host);
}

function release(host: HTMLElement): void {
  byHost.delete(host);
  unwatch(host);
}

/**
 * Forget the pictures of one column that have left the page, such as Live Preview widgets scrolled
 * out and rebuilt. Reading view sections are detached and reattached while scrolling, so they are
 * not pruned: their pictures are cleared when Obsidian discards the section.
 */
export function pruneFloats(host: HTMLElement): void {
  const set = byHost.get(host);
  if (!set) return;
  for (const el of set) if (!el.isConnected) { set.delete(el); entries.delete(el); markViews(el, false); }
  if (set.size === 0) release(host);
}

/** Forget every picture of a column, as when its editor closes. */
export function releaseFloats(host: HTMLElement): void {
  byHost.get(host)?.forEach((el) => clearFloat(el));
  release(host);
}

/**
 * Centre a picture in its column (`pw:center`): CSS only (styles.css), so it holds on screen and on paper
 * at any width. Returns true when the picture changed.
 */
export function setCenter(el: HTMLElement): boolean {
  if (el.dataset.patchworkCenter !== undefined) return false;
  el.dataset.patchworkCenter = "";
  el.addClass("patchwork-center");
  return true;
}

/** Put a centred picture back as Obsidian drew it. */
export function clearCenter(el: HTMLElement): void {
  el.removeClass("patchwork-center");
  delete el.dataset.patchworkCenter;
}

const crops = new WeakMap<HTMLElement, { crop: SingleCrop; img: HTMLImageElement | null; onLoad: () => void }>();

/** The `<img>` of a picture element: the element itself or the image inside Obsidian's embed. */
/** Re-aim a cropped picture at its focus point, once its image's shape is known. */
function aim(el: HTMLElement): void {
  const entry = crops.get(el);
  if (!entry) return;
  el.style.setProperty("--patchwork-crop-position", cropPosition(entry.crop, naturalAspect(imageIn(el))));
}

/**
 * Show a single picture at its crop's shape (`pw:crop`), covering it, framed by its focus point: CSS only
 * (styles.css), on screen and on paper. Calling it again updates the picture. It aims only the image the
 * element holds now, so a caller must call it again when Obsidian adds or replaces the image. Returns
 * true when the picture changed.
 */
export function setCrop(el: HTMLElement, crop: SingleCrop): boolean {
  const prev = crops.get(el);
  const img = imageIn(el);
  const same = prev && prev.img === img && prev.crop.ratio === crop.ratio && prev.crop.focus.x === crop.focus.x && prev.crop.focus.y === crop.focus.y;
  if (same) return false;
  if (prev?.img) prev.img.removeEventListener("load", prev.onLoad);
  const onLoad = () => aim(el);
  crops.set(el, { crop, img, onLoad });
  // Obsidian may swap or reload the image (a changed file, a resize): aim again each time it loads.
  img?.addEventListener("load", onLoad);
  el.addClass("patchwork-crop");
  el.style.setProperty("--patchwork-crop-ratio", crop.ratio);
  aim(el);
  return true;
}

/** Show a cropped picture whole again, as Obsidian draws it. */
export function clearCrop(el: HTMLElement): void {
  const entry = crops.get(el);
  if (entry?.img) entry.img.removeEventListener("load", entry.onLoad);
  crops.delete(el);
  el.removeClass("patchwork-crop");
  el.style.removeProperty("--patchwork-crop-ratio");
  el.style.removeProperty("--patchwork-crop-position");
}

/**
 * Show a single picture's caption in the note (`pw:captions`): under the picture or over its bottom edge,
 * as galleries and collages do. Only on Obsidian's picture element, which can hold it; a bare `<img>`
 * keeps its caption for the lightbox. Calling it again updates the caption. Returns true when it changed.
 */
export function setSingleCaption(el: HTMLElement, caption: SingleCaption): boolean {
  if (el.tagName === "IMG") return false;
  const shown = el.querySelector<HTMLElement>(":scope > .patchwork-single-caption");
  if (shown && shown.dataset.mode === caption.mode && shown.textContent === caption.text) return false;
  shown?.remove();
  const cap = createDiv();
  // Overlaid: the same look as a gallery cell's caption. Underneath: muted text under the picture.
  cap.className = caption.mode === "overlay" ? "patchwork-single-caption patchwork-cell-caption" : "patchwork-single-caption is-under";
  cap.dataset.mode = caption.mode;
  cap.setAttribute("aria-hidden", "true");
  cap.createSpan({ text: caption.text });
  el.append(cap);
  el.addClass("patchwork-captioned");
  return true;
}

/** Take a single picture's caption out of the note again. */
export function clearSingleCaption(el: HTMLElement): void {
  el.querySelector(":scope > .patchwork-single-caption")?.remove();
  el.removeClass("patchwork-captioned");
}
