// Pure: turning a collage into a gallery and back, splitting a collage, and the blank lines a
// rewritten block needs around it. No DOM, no Obsidian imports.
import type { BlockKind, BlockLines } from "./block.ts";
import { collageBody, collageHeaderLine, collageTitle, hasEmbedMark, isCollageHeader, isQuoted, parseCollageHeader } from "./header.ts";
import { setTemplateId } from "./layoutEdit.ts";
import type { NoteIndex } from "./noteIndex.ts";
import { replaceLines } from "./noteLines.ts";
import { setHeaderAspect } from "./overrides.ts";
import { findEmbedSpans, parseImageLine } from "./embed.ts";

/**
 * The pictures written in a collage header's title, as they are written there. Null when it holds an embed that
 * is not read as a picture (a video, a web address without an ending), so that it is never dropped silently.
 */
function titlePictures(header: string): string[] | null {
  const title = collageTitle(header);
  const spans = findEmbedSpans(title);
  const others = spans.reduceRight((rest, s) => `${rest.slice(0, s.from)} ${rest.slice(s.to)}`, title);
  return hasEmbedMark(others) ? null : spans.map((s) => s.text);
}

/**
 * A collage callout as a plain auto-gallery: the header goes, the quote markers go, and the image
 * lines stay in order, after any pictures in the title, each on a line of its own (PAT-239). Only the title's
 * words are dropped, as the Convert button says. Returns null when the callout holds anything but images
 * below its header (text would end up inside the gallery's paragraph and stop it being a gallery), or an
 * embed in a title that is not read as an image.
 */
export function collageToGallery(text: string): string | null {
  const body = collageBody(removeStrayCollageHeaders(text));
  const title = titlePictures(text.split("\n")[0]);
  if (!body || !title || body.some(({ line }) => !parseImageLine(line, true))) return null;
  const lines = [...title, ...body.map(({ line }) => line)];
  return lines.length ? lines.join("\n") : null;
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
 * `collageToGallery` refuses the collage, as a gallery has no place for what it holds.
 */
export function convertBlock({ lines }: NoteIndex, block: BlockLines): string[] | null {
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
 * deleting the blank line between them). A picture in such a header's title stays, on a line of its own in
 * the header's place: the collage shows it (PAT-239). A header with any other embed in its title is left as it
 * is, so that nothing the collage shows goes without a word. The first line, the real header, is kept. Returns
 * the text unchanged when there are none.
 */
export function removeStrayCollageHeaders(text: string): string {
  const lines = text.split("\n");
  if (!isCollageHeader(lines[0])) return text;
  return lines.flatMap((l, i) => (i > 0 && isCollageHeader(l) ? titlePictures(l)?.map((p) => `> ${p}`) ?? [l] : [l])).join("\n");
}
