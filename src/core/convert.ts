// Pure: turning a collage into a gallery and back, splitting a collage, and the blank lines a
// rewritten block needs around it. No DOM, no Obsidian imports.
import type { BlockKind, BlockLines } from "./block.ts";
import { collageBody, collageHeaderLine, isCollageHeader, isQuoted, parseCollageHeader } from "./header.ts";
import { setTemplateId } from "./layoutEdit.ts";
import { type Note, readNote } from "./noteIndex.ts";
import { replaceLines } from "./noteLines.ts";
import { setHeaderAspect } from "./overrides.ts";
import { findEmbedSpans, parseImageLine } from "./params.ts";

/**
 * A collage callout as a plain auto-gallery: the header goes, the quote markers go, and the image
 * lines stay in order. Returns null when the callout holds anything but images (text would end up
 * inside the gallery's paragraph and stop it being a gallery), so no content is ever dropped.
 */
export function collageToGallery(text: string): string | null {
  const body = collageBody(text);
  if (!body || body.some(({ line }) => !parseImageLine(line, true))) return null;
  return body.length ? body.map(({ line }) => line).join("\n") : null;
}

/** An auto-gallery's image lines as an Auto collage callout. */
export function galleryToCollage(text: string): string {
  return [collageHeaderLine(null), ...text.split("\n").filter((l) => l.trim() !== "").map((l) => `> ${l}`)].join("\n");
}

/**
 * A blank line to put after a rewritten block whose next line has text, so the two do not run
 * together. `next` is the line after the block, or undefined at the end of the note.
 */
export function blankAfter(next: string | undefined): string {
  return next !== undefined && next.trim() ? "\n" : "";
}

/**
 * The blank lines to put around a block converted into a gallery or a collage, given the lines just
 * before and after it (undefined at the start or end of the note). A gallery needs one after text above,
 * which would otherwise take its images into the paragraph; a collage needs one after a quote above,
 * which would otherwise swallow its callout. Either needs one before text below.
 */
export function convertPadding(into: BlockKind, prev: string | undefined, next: string | undefined): { pre: string; post: string } {
  const merges = prev !== undefined && (into === "gallery" ? prev.trim() !== "" : isQuoted(prev));
  return { pre: merges ? "\n" : "", post: blankAfter(next) };
}

/**
 * The note's lines with `block` turned into the other kind, kept apart from the lines around it. Null when
 * a collage holds anything but images, which a gallery has no place for.
 */
export function convertBlock(note: Note, block: BlockLines): string[] | null {
  const { lines } = readNote(note);
  const text = lines.slice(block.startLine, block.endLine + 1).join("\n");
  const into: BlockKind = block.kind === "gallery" ? "collage" : "gallery";
  const converted = into === "collage" ? galleryToCollage(text) : collageToGallery(text);
  if (converted === null) return null;
  const { pre, post } = convertPadding(into, lines[block.startLine - 1], lines[block.endLine + 1]);
  return replaceLines(lines, block.startLine, block.endLine, (pre + converted + post).split("\n"));
}

/**
 * Split one collage callout into several, in order, with the given numbers of images (each at least 1,
 * adding up to the collage's image count; a part with one image just shows that image). The first keeps the header's title, fold marker and own
 * settings; the others get a plain header with the same words after the bar. Every collage is Auto, since
 * a named template no longer matches the new counts. Blocks are separated by a blank line. Returns
 * null when the sizes do not fit, or when the callout holds anything but one image per line (text
 * would be lost), so nothing is ever dropped.
 */
export function splitCollage(text: string, sizes: number[]): string | null {
  const lines = text.split("\n");
  const parsed = collageBody(text);
  if (!parsed || parsed.some(({ line }) => !parseImageLine(line, true) || findEmbedSpans(line).length !== 1)) return null;
  const body = parsed.map(({ raw }) => raw);
  if (sizes.length < 2 || sizes.some((s) => s < 1) || sizes.reduce((a, b) => a + b, 0) !== body.length) return null;
  const firstHeader = setHeaderAspect(setTemplateId(lines[0], null), null);
  // The same words after the bar as written, so one the plugin does not know is in every part.
  const plainHeader = collageHeaderLine(null, parseCollageHeader(firstHeader)?.meta);
  const out: string[] = [];
  let at = 0;
  sizes.forEach((size, i) => {
    out.push([i === 0 ? firstHeader : plainHeader, ...body.slice(at, at + size)].join("\n"));
    at += size;
  });
  return out.join("\n\n");
}

/**
 * Remove collage header lines that sit inside a collage (left behind when two collages are joined by
 * deleting the blank line between them). The first line, the real header, is kept. Returns the text
 * unchanged when there are none.
 */
export function removeStrayCollageHeaders(text: string): string {
  const lines = text.split("\n");
  if (!isCollageHeader(lines[0])) return text;
  const kept = lines.filter((l, i) => i === 0 || !isCollageHeader(l));
  return kept.length === lines.length ? text : kept.join("\n");
}
