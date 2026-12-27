// A new collage, gallery or single image before it is inserted: its text, what it goes in as, its own undo
// history, and the stand-ins for images that are not in the vault yet. Pure, no DOM or Obsidian imports.
import { MIN_IMAGES } from "./arrange.ts";
import { buildCollageBlock, ensureEmbed } from "./collage.ts";
import { collageToGallery, galleryToCollage } from "./convert.ts";
import { setEmbedParam } from "./embedEdit.ts";
import type { BlockKind } from "./block.ts";
import { collageHeaderLine, isQuoted } from "./header.ts";
import { mapSegments, segmentsOf } from "./embedSegments.ts";
import { findEmbedSpans } from "./params.ts";

/** A collage with no images. The text helpers in edit.ts, layoutEdit.ts and convert.ts build on it. */
export const EMPTY_COLLAGE = collageHeaderLine(null);

/** A gallery with no images. */
export const EMPTY_GALLERY = "";

export function draftKind(text: string): BlockKind {
  return isQuoted(text) ? "collage" : "gallery";
}

/**
 * The block for a new gallery: one embed per line, so it is a gallery with either same-line setting.
 * pw:solo is dropped, as it would keep that image out of the gallery it was just put into.
 */
export function buildGalleryBlock(embeds: string[]): string {
  return embeds.map((e) => setEmbedParam(ensureEmbed(e), "solo", null)).join("\n");
}

/** The block a finished draft writes: a gallery is written afresh, one image per line, and a collage as it is. */
export function draftBlock(text: string): string {
  return draftKind(text) === "gallery" ? buildGalleryBlock(findEmbedSpans(text).map((s) => s.text)) : text;
}

/** A draft as the other kind of block. Unlike a block in a note, it may have no images yet. */
export function convertDraft(text: string): string {
  if (draftKind(text) === "gallery") return text ? galleryToCollage(text) : buildCollageBlock(null, []);
  return collageToGallery(text) ?? EMPTY_GALLERY;
}

/** What Insert writes for a draft. "images" are separate pictures: an empty draft, or several with galleries turned off. */
export type DraftNoun = "image" | "images" | BlockKind;

/** Whether a draft with this many images can be inserted: one is enough for a gallery draft (a single image line). */
export function canInsertDraft(kind: BlockKind, count: number): boolean {
  return count >= (kind === "collage" ? MIN_IMAGES : 1);
}

/** What a draft with this many images goes in as. `images`: it was opened by Insert images, which only matters while it is empty. */
export function draftNoun(kind: BlockKind, count: number, o: { galleries: boolean; images: boolean }): DraftNoun {
  if (kind === "collage") return "collage";
  if (count === 1) return "image";
  return !o.galleries || (count === 0 && o.images) ? "images" : "gallery";
}

/** What the dialog says about inserting a draft with this many images: what it goes in as, or what it still needs. */
export function draftHint(kind: BlockKind, count: number, galleries: boolean): string | null {
  if (kind === "collage") {
    if (count >= MIN_IMAGES) return null;
    return count ? "Add one more image to insert the collage." : `Add at least ${MIN_IMAGES} images to make a collage.`;
  }
  if (count === 0) return galleries ? "Add an image. Two or more make a gallery." : "Add one or more images.";
  if (count === 1) return `This goes in as a single image. ${galleries ? "Add another to make a gallery. " : ""}A collage needs at least ${MIN_IMAGES} images.`;
  return galleries ? "These go in as one gallery." : "These go in as separate images, because galleries are turned off in settings.";
}

export interface History {
  readonly past: readonly string[];
  readonly present: string;
  readonly future: readonly string[];
}

export function newHistory(text: string): History {
  return { past: [], present: text, future: [] };
}

export function record(h: History, next: string): History {
  return next === h.present ? h : { past: [...h.past, h.present], present: next, future: [] };
}

export function undo(h: History): History {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redo(h: History): History {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}

/** The link target standing in for the n-th image that is waiting to be saved. */
export function pendingTarget(n: number, name: string): string {
  return `patchwork-pending-${n}.${/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? "png"}`;
}

/**
 * Replace each stand-in with the link to its saved image (`links` is keyed by stand-in target),
 * keeping the caption and settings given to it in the draft.
 */
export function resolvePending(text: string, links: ReadonlyMap<string, string>): string {
  let out = text;
  // Back to front, so earlier positions stay valid.
  for (const span of findEmbedSpans(text).reverse()) {
    const link = links.get(span.embed.target);
    if (link === undefined) continue;
    const own = segmentsOf(span.text);
    out = out.slice(0, span.from) + (own.join("|") ? mapSegments(link, () => own) : link) + out.slice(span.to);
  }
  return out;
}

export interface Placed {
  /** What identifies the image (its file), however its link is written. */
  key: string;
  text: string;
}

/**
 * Indexes of the selected images that are now in the draft, and so leave their old place. An embed
 * written exactly as before is matched first; an edited one is matched by its image.
 */
export function usedSources(sources: readonly Placed[], draft: readonly Placed[]): Set<number> {
  const used = new Set<number>();
  const left = [...draft];
  for (const same of [(a: Placed, b: Placed) => a.key === b.key && a.text === b.text, (a: Placed, b: Placed) => a.key === b.key]) {
    sources.forEach((source, i) => {
      if (used.has(i)) return;
      const k = left.findIndex((d) => same(source, d));
      if (k >= 0) { used.add(i); left.splice(k, 1); }
    });
  }
  return used;
}
