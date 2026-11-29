// DOM side of collage rendering. Works on the callout element Obsidian has already rendered
// (same structure in Reading view and Live Preview): it moves the existing embed elements
// into a CSS grid built from template data. Images are never cloned or re-fetched.
import { parseAlt, parseCalloutType } from "../core/params";
import { focusToPosition } from "../core/focus";
import { formatCollageMetadata, parseCollageMetadata } from "../core/overrides";
import { cellAspects, collageAspect, resolveTemplate, type Template } from "../core/templates";
import { refFromCollage, requestEdit, requestSettings, revealSource } from "../ui/editBridge";
import { createToolbar } from "../ui/toolbar";

const FALLBACK_ASPECT = 1.5;
const LETTERS = "abcdefghi";

interface Item { host: HTMLElement; img: HTMLImageElement }

const watched = new WeakSet<HTMLImageElement>();
const lastKey = new WeakMap<HTMLElement, string>();

function collectItems(content: HTMLElement): Item[] {
  const items: Item[] = [];
  content.querySelectorAll("img").forEach((img) => {
    const host = (img.closest("span.internal-embed") as HTMLElement | null) ?? img;
    if (!items.some((i) => i.host === host)) items.push({ host, img });
  });
  return items;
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
 * Build or rebuild the collage layout inside one callout element.
 * Safe to call repeatedly; it only rebuilds when the images or their shapes changed.
 */
export function renderCollage(callout: HTMLElement, templates: Template[], onNeedsRerender: () => void, defaultHeight = 1): void {
  try {
    const parsed = parseCalloutType(callout.getAttribute("data-callout") ?? "");
    const content = callout.querySelector(":scope > .callout-content") as HTMLElement | null;
    if (!parsed || !content) return;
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
    const heightMultiplier = own.height ?? defaultHeight;
    const resolved = resolveTemplate(parsed.templateId, aspects.map((a) => (Number.isFinite(a) ? a : FALLBACK_ASPECT)), templates);
    const inEditor = !!callout.closest(".cm-editor");
    const key = [resolved.template?.id ?? "none", resolved.mismatch, inEditor, heightMultiplier, formatCollageMetadata(own), items.length, ...aspects.map((a) => a.toFixed(3))].join("|");
    if (lastKey.get(callout) === key && content.querySelector(":scope > .pthwk-collage")) return;
    lastKey.set(callout, key);

    callout.classList.add("pthwk-collage-callout");
    content.querySelectorAll(":scope > .pthwk-collage, :scope > .pthwk-cap-note").forEach((n) => n.remove());
    const t = resolved.template;
    if (!t) return; // fewer than 2 images: leave the plain stack

    const grid = document.createElement("div");
    grid.className = "pthwk-collage";
    grid.dataset.template = t.id;
    // Gap and corner radius default to the plugin-wide values (CSS variables on the page); a collage
    // that sets its own overrides them for itself only.
    if (own.gap !== undefined) grid.style.setProperty("--pthwk-collage-gap", `${own.gap}px`);
    if (own.radius !== undefined) grid.style.setProperty("--pthwk-collage-radius", `${own.radius}px`);
    // Auto picks the overall shape that crops these images least; an explicit template keeps its own.
    // The height multiplier (the collage's own, else the plugin default) then scales the height.
    const shape = collageAspect(resolved, heightMultiplier) ?? undefined;
    grid.dataset.baseAspect = String(collageAspect(resolved, 1));
    grid.style.aspectRatio = String(shape);
    grid.style.gridTemplateColumns = t.columns;
    grid.style.gridTemplateRows = t.rows;
    grid.style.gridTemplateAreas = t.areas.map((a) => `'${a}'`).join(" ");

    items.slice(0, t.count).forEach(({ host, img }, i) => {
      const cell = document.createElement("div");
      cell.className = "pthwk-collage-cell";
      cell.style.gridArea = LETTERS[i];
      // The focal point is converted per cell from the image's and the cell's shapes. Until the image
      // has loaded its shape is unknown (it re-renders on load), so it stays centred.
      const focus = parseAlt(host.getAttribute("alt") ?? img.alt ?? "").focus;
      if (focus && Number.isFinite(aspects[i])) {
        const pos = focusToPosition(focus, aspects[i], cellAspects(t, shape)[i]);
        img.style.objectPosition = `${pos.x}% ${pos.y}%`;
      } else img.style.objectPosition = "";
      host.classList.remove("pthwk-capped");
      cell.appendChild(host);
      grid.appendChild(cell);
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

    // A collage holds up to 9 images. The rest are not drawn (they stay in the note, untouched) and a
    // notice says what to do instead.
    if (items.length > t.count) {
      const extras = items.slice(t.count);
      extras.forEach(({ host }) => host.classList.add("pthwk-capped"));
      const note = document.createElement("div");
      note.className = "pthwk-cap-note";
      note.textContent = `${extras.length} more image${extras.length === 1 ? " is" : "s are"} not shown. A collage holds up to ${t.count}: split this into several collages, or mix collages and galleries.`;
      grid.after(note);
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

/** Re-render every attached collage (after a setting changed). */
export function refreshAllCollages(): void { refreshers.forEach((fn) => fn()); }

export function attachCollage(callout: HTMLElement, templates: Template[], getHeight: () => number = () => 1): () => void {
  let raf = 0;
  let stopped = false;
  const run = () => {
    raf = 0;
    if (stopped) return;
    renderCollage(callout, templates, schedule, getHeight());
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
  return () => { refreshers.delete(schedule); stopped = true; stopObserver(); window.clearTimeout(timeout); if (raf) cancelAnimationFrame(raf); };
}
