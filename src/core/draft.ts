// A new collage or gallery before it is inserted: its text, its own undo history, and the stand-ins for images
// that are not in the vault yet. Pure, no DOM or Obsidian imports.
import { buildCollageBlock, ensureEmbed } from "./collage.ts";
import { collageToGallery, galleryToCollage, setEmbedParam } from "./edit.ts";
import { collageHeaderLine, isQuoted } from "./header.ts";
import { findEmbedSpans } from "./params.ts";

/** A collage with no images. The text helpers in edit.ts build on it. */
export const EMPTY_COLLAGE = collageHeaderLine(null);

/** A gallery with no images. */
export const EMPTY_GALLERY = "";

export function draftKind(text: string): "collage" | "gallery" {
  return isQuoted(text) ? "collage" : "gallery";
}

/**
 * The block for a new gallery: one embed per line, so it is a gallery with either same-line setting.
 * pw:solo is dropped, as it would keep that image out of the gallery it was just put into.
 */
export function buildGalleryBlock(embeds: string[]): string {
  return embeds.map((e) => setEmbedParam(ensureEmbed(e), "solo", null)).join("\n");
}

/** A draft as the other kind of block. Unlike a block in a note, it may have no images yet. */
export function convertDraft(text: string): string {
  if (draftKind(text) === "gallery") return text ? galleryToCollage(text) : buildCollageBlock(null, []);
  return collageToGallery(text) ?? EMPTY_GALLERY;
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

/** The pipe-separated text of an embed: after the target of a wikilink, or the alt of a markdown one. */
function segments(embed: string): string {
  const wiki = /^!\[\[[^\]|]+((?:\|[^\]]*)?)\]\]$/.exec(embed);
  if (wiki) return wiki[1].slice(1);
  return /^!\[([^\]]*)\]\(/.exec(embed)?.[1] ?? "";
}

/** `link` carrying `text` as its segments, in place of any it had. */
function withSegments(link: string, text: string): string {
  const wiki = /^!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/.exec(link);
  if (wiki) return `![[${wiki[1]}|${text}]]`;
  return link.replace(/^!\[[^\]]*\]/, () => `![${text}]`);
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
    const own = segments(span.text);
    out = out.slice(0, span.from) + (own ? withSegments(link, own) : link) + out.slice(span.to);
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
