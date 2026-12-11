// Floating, centring, cropping or captioning a picture on screen and on paper. A floated picture is styled only while its column leaves a
// readable line beside it (core/float.ts); otherwise it is left exactly as Obsidian draws it. One
// ResizeObserver per window re-decides as columns change width (window resize, phone rotation, print).
import { cropPosition, floatFits, type SingleCaption, type SingleCrop } from "../core/float";
import { naturalAspect } from "../gallery/embeds";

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

function observerFor(win: Window): ResizeObserver {
  let ro = observers.get(win);
  if (!ro) {
    ro = new (win as Window & typeof window).ResizeObserver((records) => {
      for (const r of records) byHost.get(r.target as HTMLElement)?.forEach(decide);
    });
    observers.set(win, ro);
  }
  return ro;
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
 * Float `el`, a picture whose column is `host`. Calling it again updates the picture. Returns true
 * when the picture changed on screen.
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
    observerFor(host.ownerDocument.defaultView ?? window).observe(host);
  }
  set.add(el);
  return decide(el);
}

/** Put a picture back as Obsidian drew it. */
export function clearFloat(el: HTMLElement): void {
  const entry = entries.get(el);
  entries.delete(el);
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
  observers.get(host.ownerDocument.defaultView ?? window)?.unobserve(host);
}

/**
 * Forget the pictures of one column that have left the page, such as Live Preview widgets scrolled
 * out and rebuilt. Reading view sections are detached and reattached while scrolling, so they are
 * not pruned: their pictures are cleared when Obsidian discards the section.
 */
export function pruneFloats(host: HTMLElement): void {
  const set = byHost.get(host);
  if (!set) return;
  for (const el of set) if (!el.isConnected) { set.delete(el); entries.delete(el); }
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
const imageOf = (el: HTMLElement): HTMLImageElement | null => (el.tagName === "IMG" ? (el as HTMLImageElement) : el.querySelector("img"));

/** Re-aim a cropped picture at its focus point, once its image's shape is known. */
function aim(el: HTMLElement): void {
  const entry = crops.get(el);
  if (!entry) return;
  el.style.setProperty("--patchwork-crop-position", cropPosition(entry.crop, naturalAspect(imageOf(el))));
}

/**
 * Show a single picture at its crop's shape (`pw:crop`), covering it, framed by its focus point: CSS only
 * (styles.css), on screen and on paper. Calling it again updates the picture. Returns true when the
 * picture changed.
 */
export function setCrop(el: HTMLElement, crop: SingleCrop): boolean {
  const prev = crops.get(el);
  const img = imageOf(el);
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
