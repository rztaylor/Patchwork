// Reading view auto-gallery. A Markdown post-processor finds paragraphs that contain nothing but
// two or more images, and re-wraps the existing rendered image elements into justified rows.
// Images are moved, never cloned, so Obsidian's resolved URLs and lazy loading are kept.
import { cropAspect } from "../core/crop";
import { planParagraph, sharesLine } from "../core/galleryRuns";
import { standsAlone, type parseAlt } from "../core/params";
import { shownCaption } from "../core/caption";
import type { PatchworkSettings } from "../core/settings";
import { COLLAGE_CALLOUT, EDITOR, embedCaption, embedName, embedParams, imageIn, isImageEmbed, naturalAspect } from "./embeds";
import { makeOpenable, mountRows } from "./layout";
import { BoundedCache } from "../core/boundedCache";
import { divIn, isHTMLElement, watchChildren } from "../dom";

// Image src -> aspect ratio, kept for the pictures most recently seen.
const aspectCache = new BoundedCache<string, number>(2000);

interface Unit { host: HTMLElement; params: ReturnType<typeof parseAlt>; /** Line breaks before it in the paragraph. */ line: number }

/**
 * The image units of a paragraph, or null if the paragraph holds anything else (text, links,
 * other elements). `<br>` and whitespace between images are fine.
 */
function paragraphUnits(p: HTMLElement): Unit[] | null {
  const units: Unit[] = [];
  let brs = 0;
  for (const node of Array.from(p.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      if ((node.textContent ?? "").trim()) return null;
      continue;
    }
    if (!isHTMLElement(node)) return null;
    if (node.tagName === "BR") { brs++; continue; }
    if (!isImageEmbed(node) || node.querySelector("a")) return null;
    units.push({ host: node, params: embedParams(node), line: brs });
  }
  return units;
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
      if (p.closest(`${COLLAGE_CALLOUT}, .patchwork-gallery, .patchwork-collage, table`)) return;
      if (p.closest("a")) return;
      const units = paragraphUnits(p);
      if (!units || units.length < 2) return;
      const crowded = sharesLine(units.map((u) => u.line), s.sameLine, ctx.strictLineBreaks);
      const plan = planParagraph(units.map((u, i) => crowded[i] || standsAlone(u.params)));
      if (!plan) return;

      // Rebuild the paragraph in note order: each run becomes a gallery, and the pictures between runs
      // (solo pictures) stay together in a plain paragraph at their original position. Pictures are
      // moved, not copied, so the plan holds each exactly once.
      const pieces = plan.map((piece) => {
        const pieceUnits = piece.items.map((i) => units[i]);
        if (piece.kind === "gallery") return buildGallery(pieceUnits, ctx);
        const plain = p.cloneNode(false) as HTMLElement;
        // Stay stacked, as without the plugin, but spaced like a gallery block (a floated picture floats here).
        // Pictures sharing a line stay side by side, so they are not made blocks; a line break keeps
        // each such line apart from the picture before it, which was dropped with the paragraph's <br>s.
        let prevBlock = false;
        piece.items.forEach((i, k) => {
          const u = units[i];
          const block = piece.stacked.includes(i) && !crowded[i];
          if (block) u.host.classList.add("patchwork-stacked");
          else if (k > 0 && !prevBlock && units[piece.items[k - 1]].line !== u.line) plain.createEl("br");
          plain.append(u.host);
          prevBlock = block;
        });
        return plain;
      });
      p.replaceWith(...pieces);
    });
  } catch (e) {
    console.warn("Patchwork: reading-view gallery failed, leaving default rendering", e);
  }
}

function buildGallery(units: Unit[], ctx: ReadingContext): HTMLElement {
  const wrap = divIn(units[0].host);
  wrap.className = "patchwork-gallery";

  const watchers: (() => void)[] = [];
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
    const cell = divIn(wrap);
    cell.className = "patchwork-cell";
    cell.appendChild(u.host);
    const wire = (img: HTMLImageElement) => {
      const caption = shownCaption(u.params.caption);
      if (caption) img.dataset.patchworkCaption = caption;
      if (!img.complete || img.naturalWidth === 0) img.addEventListener("load", () => mountedRef.relayout?.(), { once: true });
    };
    const img = imgFor(u);
    if (img) wire(img);
    else {
      // Obsidian adds the <img> to an embed after rendering; wait for it.
      const stop = watchChildren(u.host, true, () => {
        const late = imgFor(u);
        if (late) { stop(); wire(late); mountedRef.relayout?.(); }
      });
      watchers.push(stop);
    }
    return cell;
  });

  // Focusable only while the lightbox is on: with it off, Enter would do nothing.
  let named = !ctx.settings.lightbox;
  const mounted = mountRows(wrap, {
    settings: ctx.settings,
    cells,
    getAspect: (i) => aspectOf(units[i]),
    getCrop: (i) => cropAspect(units[i].params.crop),
    getFocus: (i) => units[i].params.focus,
    getCaption: (i) => embedCaption(units[i].host),
    hideUntilLaidOut: true,
    // Laid out only once it has a width, so it is in the page and known to be in an editor or not.
    onLayout: () => {
      if (named) return;
      named = true;
      if (!wrap.closest(EDITOR)) cells.forEach((cell, i) => makeOpenable(cell, embedName(units[i].host)));
    },
  });
  mountedRef.relayout = mounted.relayout;
  ctx.addCleanup(wrap, () => { mounted.dispose(); watchers.forEach((stop) => stop()); });
  return wrap;
}
