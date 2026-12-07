// Reading view auto-gallery. A Markdown post-processor finds paragraphs that contain nothing but
// two or more images, and re-wraps the existing rendered image elements into justified rows.
// Images are moved, never cloned, so Obsidian's resolved URLs and lazy loading are kept.
import { cropAspect, groupRuns, standsAlone, type parseAlt } from "../core/params";
import type { PatchworkSettings } from "../core/settings";
import { embedCaption, embedName, embedParams, imageIn, isImageEmbed, naturalAspect } from "./embeds";
import { makeOpenable, mountRows } from "./layout";

const aspectCache = new Map<string, number>(); // image src -> aspect ratio

interface Unit { host: HTMLElement; params: ReturnType<typeof parseAlt> }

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
    if (!isImageEmbed(node) || node.querySelector("a")) return null;
    units.push({ host: node, params: embedParams(node) });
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
      if (p.closest('.callout[data-callout^="collage"], .patchwork-gallery, .patchwork-collage, table')) return;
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
          if (plain.firstChild) found.units[i].host.classList.add("patchwork-stacked");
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
  const wrap = createDiv();
  wrap.className = "patchwork-gallery";

  const watchers: MutationObserver[] = [];
  const mountedRef: { relayout?: () => void } = {};
  const imgFor = (u: Unit) => imageIn(u.host);
  const aspectOf = (u: Unit): number => {
    const img = imgFor(u);
    if (!img) return NaN;
    const a = naturalAspect(img);
    if (Number.isFinite(a)) {
      aspectCache.set(img.src, a);
      return a;
    }
    return aspectCache.get(img.src) ?? NaN;
  };

  const cells = units.map((u) => {
    const cell = createDiv();
    cell.className = "patchwork-cell";
    cell.appendChild(u.host);
    // Focusable only while the lightbox is on: with it off, Enter would do nothing.
    if (ctx.settings.lightbox) makeOpenable(cell, embedName(u.host));
    const wire = (img: HTMLImageElement) => {
      if (u.params.caption) img.dataset.patchworkCaption = u.params.caption;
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
    getCaption: (i) => embedCaption(units[i].host),
    hideUntilLaidOut: true,
  });
  mountedRef.relayout = mounted.relayout;
  ctx.addCleanup(wrap, () => { mounted.dispose(); watchers.forEach((w) => w.disconnect()); });
  return wrap;
}
