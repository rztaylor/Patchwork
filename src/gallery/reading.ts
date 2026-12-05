// Reading view auto-gallery. A Markdown post-processor finds paragraphs that contain nothing but
// two or more images, and re-wraps the existing rendered image elements into justified rows.
// Images are moved, never cloned, so Obsidian's resolved URLs and lazy loading are kept.
import { cropAspect, parseAlt, groupRuns, isImageTarget, standsAlone } from "../core/params";
import type { PatchworkSettings } from "../core/settings";
import { pictureName } from "../core/keyboard";
import { noteCaption } from "../core/caption";
import { makeOpenable, mountRows } from "./layout";

const aspectCache = new Map<string, number>(); // image src -> aspect ratio

interface Unit { host: HTMLElement; params: ReturnType<typeof parseAlt> }

function imageOf(host: HTMLElement): HTMLImageElement | null {
  return host.tagName === "IMG" ? (host as HTMLImageElement) : host.querySelector("img");
}

/**
 * The image units of a paragraph, or null if the paragraph holds anything else (text, links,
 * other elements). `<br>` and whitespace between images are fine. `lineSeparated` reports
 * whether every image sits on its own line (a <br> between each).
 */
function paragraphUnits(p: HTMLElement): { units: Unit[]; lineSeparated: boolean } | null {
  const units: Unit[] = [];
  let brs = 0;
  for (const node of Array.from(p.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      if ((node.textContent ?? "").trim()) return null;
      continue;
    }
    if (!(node.instanceOf(HTMLElement))) return null;
    if (node.tagName === "BR") { brs++; continue; }
    const isEmbed = node.matches("span.internal-embed, span.image-embed, img");
    // A not-yet-rendered embed has no <img> yet; accept it if it is marked as an image embed.
    const looksLikeImage = node.tagName === "IMG" || !!node.querySelector("img") || node.classList.contains("image-embed")
      || isImageTarget(node.getAttribute("src") ?? "");
    if (!isEmbed || !looksLikeImage || node.querySelector("a")) return null;
    const img = imageOf(node);
    const alt = node.getAttribute("alt") ?? img?.alt ?? "";
    units.push({ host: node, params: parseAlt(alt) });
  }
  return { units, lineSeparated: brs >= units.length - 1 };
}

export interface ReadingContext {
  settings: PatchworkSettings;
  strictLineBreaks: boolean;
  /** Register a cleanup that runs when Obsidian discards the rendered section. */
  addCleanup: (host: HTMLElement, fn: () => void) => void;
}

/** Process one rendered section. Never throws; on any problem the default rendering stays. */
export function processGalleries(el: HTMLElement, ctx: ReadingContext): void {
  try {
    const s = ctx.settings;
    el.querySelectorAll<HTMLElement>("p").forEach((p) => {
      if (p.closest('.callout[data-callout^="collage"], .pthwk-gallery, .pthwk-collage, table')) return;
      if (p.closest("a")) return;
      const found = paragraphUnits(p);
      if (!found || found.units.length < 2) return;
      // With line breaks kept, images must be on separate lines unless same-line detection is on.
      // Under strict line breaks the DOM cannot tell lines from spaces, so accept the paragraph.
      if (!s.sameLine && !ctx.strictLineBreaks && !found.lineSeparated) return;

      const runs = groupRuns(found.units.map((u) => standsAlone(u.params)));
      if (runs.length === 0) return;

      // Rebuild the paragraph in source order: each run becomes a gallery, and the images between
      // runs (solo images) stay together in a plain paragraph at their original position.
      const pieces: HTMLElement[] = [];
      let plain: HTMLElement | null = null;
      let i = 0;
      while (i < found.units.length) {
        const run = runs.find(([start]) => start === i);
        if (run) {
          pieces.push(buildGallery(found.units.slice(run[0], run[1] + 1), ctx));
          plain = null;
          i = run[1] + 1;
        } else {
          if (!plain) { plain = p.cloneNode(false) as HTMLElement; pieces.push(plain); }
          // Stay stacked, as without the plugin, but spaced like a gallery block (a floated picture floats here).
          if (plain.firstChild) found.units[i].host.classList.add("pthwk-stacked");
          plain.appendChild(found.units[i].host);
          i++;
        }
      }
      p.replaceWith(...pieces);
    });
  } catch (e) {
    console.warn("Patchwork: reading-view gallery failed, leaving default rendering", e);
  }
}

function buildGallery(units: Unit[], ctx: ReadingContext): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "pthwk-gallery";

  const watchers: MutationObserver[] = [];
  const mountedRef: { relayout?: () => void } = {};
  const imgFor = (u: Unit) => imageOf(u.host);
  const aspectOf = (u: Unit): number => {
    const img = imgFor(u);
    if (!img) return NaN;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      const a = img.naturalWidth / img.naturalHeight;
      aspectCache.set(img.src, a);
      return a;
    }
    return aspectCache.get(img.src) ?? NaN;
  };

  const cells = units.map((u) => {
    const cell = document.createElement("div");
    cell.className = "pthwk-cell";
    cell.appendChild(u.host);
    // Focusable only while the lightbox is on: with it off, Enter would do nothing.
    if (ctx.settings.lightbox) makeOpenable(cell, pictureName(u.host.getAttribute("alt"), u.host.getAttribute("src") ?? imgFor(u)?.src ?? ""));
    const wire = (img: HTMLImageElement) => {
      if (u.params.caption) img.dataset.pthwkCaption = u.params.caption;
      if (!img.complete || img.naturalWidth === 0) img.addEventListener("load", () => mountedRef.relayout?.(), { once: true });
    };
    const img = imgFor(u);
    if (img) wire(img);
    else {
      // Obsidian adds the <img> to an embed after rendering; wait for it.
      const mo = new MutationObserver(() => {
        const late = imgFor(u);
        if (late) { mo.disconnect(); wire(late); mountedRef.relayout?.(); }
      });
      mo.observe(u.host, { childList: true, subtree: true });
      watchers.push(mo);
    }
    return cell;
  });

  const mounted = mountRows(wrap, {
    settings: ctx.settings,
    cells,
    getAspect: (i) => aspectOf(units[i]),
    getCrop: (i) => cropAspect(units[i].params.crop),
    getFocus: (i) => units[i].params.focus,
    getCaption: (i) => noteCaption(units[i].host.getAttribute("alt") ?? imgFor(units[i])?.alt ?? null),
    hideUntilLaidOut: true,
  });
  mountedRef.relayout = mounted.relayout;
  ctx.addCleanup(wrap, () => { mounted.dispose(); watchers.forEach((w) => w.disconnect()); });
  return wrap;
}
