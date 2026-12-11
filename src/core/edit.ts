// Pure helpers that rewrite note text for the editing actions: change a collage's layout, swap or
// remove images, set a focus point. Every action is a rewrite of the source, so these are what
// the UI calls; the UI only decides which text range to replace. No DOM, no Obsidian imports.
import { formatCollageMetadata, headerOverrides, setCollageChoice, setCollageOverride, setHeaderAspect, type ChoiceKey, type ChoiceValue, type OverrideKey } from "./overrides.ts";
import { collageHeaderLine, collageType, formatCollageHeader, isCollageHeader, mapHeader, parseCollageHeader, splitHeader } from "./header.ts";
import { findEmbedSpans, parseImageLine, type EmbedSpan } from "./params.ts";

/** Lines [start, end] (inclusive, zero-based) of the quote block that starts at headerLine, or null. */
export function locateQuoteBlock(lines: string[], headerLine: number): { start: number; end: number } | null {
  if (headerLine < 0 || headerLine >= lines.length || !/^\s*>/.test(lines[headerLine])) return null;
  let end = headerLine;
  while (end + 1 < lines.length && /^\s*>/.test(lines[end + 1])) end++;
  return { start: headerLine, end };
}

/** Swap the text of the a-th and b-th image embeds in a block of text. */
export function swapEmbeds(text: string, a: number, b: number): string {
  if (a === b) return text;
  const spans = findEmbedSpans(text);
  if (a < 0 || b < 0 || a >= spans.length || b >= spans.length) return text;
  const [lo, hi] = a < b ? [spans[a], spans[b]] : [spans[b], spans[a]];
  return text.slice(0, lo.from) + hi.text + text.slice(lo.to, hi.from) + lo.text + text.slice(hi.to);
}

/** Move the image embed at index `from` so it ends up at index `to` (the others shift along). */
export function moveEmbed(text: string, from: number, to: number): string {
  if (from === to) return text;
  const spans = findEmbedSpans(text);
  if (from < 0 || to < 0 || from >= spans.length || to >= spans.length) return text;
  // Re-slot the embed texts into the same positions in the new order.
  const order = spans.map((_, i) => i);
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  let out = "";
  let at = 0;
  spans.forEach((span, slot) => {
    out += text.slice(at, span.from) + spans[order[slot]].text;
    at = span.to;
  });
  return out + text.slice(at);
}

/**
 * Remove the i-th image embed. If that leaves its line with nothing but a quote marker, the whole
 * line goes too, so no empty `>` line is left behind.
 */
export function removeEmbed(text: string, i: number): string {
  const spans = findEmbedSpans(text);
  if (i < 0 || i >= spans.length) return text;
  const { from, to } = spans[i];
  const removed = text.slice(0, from) + text.slice(to);
  // lastIndexOf from -1 would still look at index 0, so the first line is handled on its own.
  const lineStart = from > 0 ? removed.lastIndexOf("\n", from - 1) + 1 : 0;
  const nl = removed.indexOf("\n", from);
  const lineEnd = nl === -1 ? removed.length : nl;
  const line = removed.slice(lineStart, lineEnd);
  if (/^[\s>]*$/.test(line)) {
    // Drop the line and one adjoining newline.
    return lineStart > 0
      ? removed.slice(0, lineStart - 1) + removed.slice(lineEnd)
      : removed.slice(lineEnd + (nl === -1 ? 0 : 1));
  }
  return removed;
}

/** Set a collage callout's template id (null means auto), keeping any fold marker and title. */
export function setTemplateId(headerLine: string, id: string | null): string {
  const h = parseCollageHeader(headerLine);
  return h ? formatCollageHeader({ ...h, type: collageType(id) }) : headerLine;
}

/**
 * Add, replace or remove a `pw:` parameter on one image embed, leaving the link itself untouched.
 * value null removes it; "" writes a bare flag (`pw:solo`); anything else writes `pw:key=value`.
 */
export function setEmbedParam(embed: string, key: string, value: string | null): string {
  const isParam = (seg: string) => new RegExp(`^\\s*pw:${key}(=|\\s*$)`, "i").test(seg);
  const apply = (segments: string[]): string[] => {
    const kept = segments.filter((seg) => !isParam(seg));
    if (value === null) return kept;
    const param = value === "" ? `pw:${key}` : `pw:${key}=${value}`;
    // Obsidian reads a size (`300`) only as the last segment, so a new parameter goes before it.
    const sized = kept.length > 0 && SIZE_SEGMENT.test(kept[kept.length - 1]);
    return sized ? [...kept.slice(0, -1), param, kept[kept.length - 1]] : [...kept, param];
  };
  return mapSegments(embed, apply);
}

const FLOAT_SEGMENT = /^\s*pw:float(=|\s*$)/i;
const CENTER_SEGMENT = /^\s*pw:center\s*(=.*)?$/i;
const FLOAT_WIDTH_TEXT = /^\s*\d+(?:\.\d+)?\s*%?\s*$/;

/**
 * Float an embed left or right, or stop floating it (null). A new float gets the default width
 * (`pw:float=right,40`); a float that has a width keeps it as written and only changes side; the
 * side it already has changes nothing. The parameter stays where it was among the others; the link
 * and the rest are untouched.
 */
export function setEmbedFloat(embed: string, side: "left" | "right" | null, defaultWidth: number): string {
  return mapSegments(embed, (segments) => {
    const at = segments.findIndex((seg) => FLOAT_SEGMENT.test(seg));
    const rest = segments.filter((seg, k) => k === at || !FLOAT_SEGMENT.test(seg));
    if (side === null) return rest.filter((seg) => !FLOAT_SEGMENT.test(seg));
    // Side and width as the parser reads them: the text before the first comma, and after it up to any second one.
    const [sideText = "", written = ""] = at < 0 ? [] : segments[at].split("=").slice(1).join("=").split(",");
    if (sideText.trim().toLowerCase() === side) return segments;
    const value = `pw:float=${side},${FLOAT_WIDTH_TEXT.test(written) ? written : defaultWidth}`;
    if (at >= 0) return rest.map((seg) => (FLOAT_SEGMENT.test(seg) ? value : seg));
    // A size must stay last for Obsidian to read it.
    const sized = rest.length > 0 && SIZE_SEGMENT.test(rest[rest.length - 1]);
    return sized ? [...rest.slice(0, -1), value, rest[rest.length - 1]] : [...rest, value];
  });
}

/**
 * Set the width of a floated embed (`pw:float=right,33`), keeping its side and everything else. An
 * embed that is not floated is returned unchanged.
 */
export function setEmbedFloatWidth(embed: string, width: number): string {
  return mapSegments(embed, (segments) => segments.map((seg) => {
    if (!FLOAT_SEGMENT.test(seg)) return seg;
    const side = seg.split("=").slice(1).join("=").split(",")[0] ?? "";
    return side.trim() ? `pw:float=${side.trim()},${width}` : seg;
  }));
}

/** Obsidian's own size (`300` or `300x200`). Obsidian reads it only as the last segment. */
const SIZE_SEGMENT = /^\s*\d+(x\d+)?\s*$/;

/**
 * Give an embed one alignment: float it left or right (setEmbedFloat), centre it (`pw:center`), or
 * neither (null). Choosing one removes the other, so a picture never carries both; a picture already
 * aligned as asked is returned unchanged. The link and the other parameters are kept. `pw:center` goes
 * before a size at the end, which must stay last for Obsidian to read it (a centred picture keeps its size).
 */
export function setEmbedAlign(embed: string, align: "left" | "right" | "center" | null, defaultWidth: number): string {
  if (align === "center") {
    return mapSegments(embed, (segments) => {
      const kept = segments.filter((seg) => !FLOAT_SEGMENT.test(seg));
      if (kept.some((seg) => CENTER_SEGMENT.test(seg))) return kept;
      const sized = kept.length > 0 && SIZE_SEGMENT.test(kept[kept.length - 1]);
      return sized ? [...kept.slice(0, -1), "pw:center", kept[kept.length - 1]] : [...kept, "pw:center"];
    });
  }
  return setEmbedFloat(mapSegments(embed, (segments) => segments.filter((seg) => !CENTER_SEGMENT.test(seg))), align, defaultWidth);
}

/**
 * An embed as it goes into a collage (PAT-156): without `pw:float`, `pw:center` or Obsidian's size,
 * which do nothing there. The link, caption and other parameters (crop, focus) are kept.
 */
export function embedForCollage(embed: string): string {
  return mapSegments(embed, (segments) => {
    const kept = segments.filter((seg) => !FLOAT_SEGMENT.test(seg) && !CENTER_SEGMENT.test(seg));
    return kept.length && SIZE_SEGMENT.test(kept[kept.length - 1]) ? kept.slice(0, -1) : kept;
  });
}

/** Rewrite the `|`-separated segments after an embed's link (wikilink) or in its alt text (markdown). */
function mapSegments(embed: string, apply: (segments: string[]) => string[]): string {
  const wiki = /^!\[\[([^\]|]+?)((?:\|[^\]]*)?)\]\]$/.exec(embed);
  if (wiki) {
    const next = apply(wiki[2] ? wiki[2].slice(1).split("|") : []);
    return `![[${wiki[1]}${next.length ? "|" + next.join("|") : ""}]]`;
  }
  const md = /^!\[([^\]]*)\]\(([\s\S]*)\)$/.exec(embed);
  if (md) return `![${apply(md[1] ? md[1].split("|") : []).join("|")}](${md[2]})`;
  return embed;
}

/** Apply setEmbedParam to the i-th image embed of a block of text. */
export function setParamOnEmbed(text: string, i: number, key: string, value: string | null): string {
  const spans: EmbedSpan[] = findEmbedSpans(text);
  if (i < 0 || i >= spans.length) return text;
  const { from, to, text: old } = spans[i];
  return text.slice(0, from) + setEmbedParam(old, key, value) + text.slice(to);
}

/**
 * After the number of images changed, a collage whose explicit template no longer has the right
 * number of cells switches to Auto, so the editor never leaves a count mismatch behind. Unknown
 * template ids and blocks without a collage header are left alone.
 */
export function fitTemplateToCount(text: string, templateCount: (id: string) => number | undefined): string {
  const { header, rest } = splitHeader(text);
  const id = parseCollageHeader(header)?.templateId;
  if (!id) return text;
  const cells = templateCount(id);
  if (cells === undefined || cells === findEmbedSpans(text).length) return text;
  return setHeaderAspect(setTemplateId(header, null), null) + rest;
}

/** Set the template id on a collage block's header line (the first line); null means Auto. */
export function withTemplateId(text: string, id: string | null): string {
  // A layout picked by hand (or Auto) drops any shape kept from an earlier lock.
  return mapHeader(text, (header) => setHeaderAspect(setTemplateId(header, id), null));
}

/**
 * Lock an Auto collage to the layout and overall shape it is showing, so that reordering or replacing
 * images does not rearrange it. A collage that already names a template is left alone.
 */
export function pinLayout(text: string, id: string, aspect: number): string {
  const { header, rest } = splitHeader(text);
  if (parseCollageHeader(header)?.templateId !== null) return text;
  return setHeaderAspect(setTemplateId(header, id), aspect) + rest;
}

/** Set or clear (null) one of a collage's own setting overrides on its header line (the first line). */
export function withOverride(text: string, key: OverrideKey, value: number | null): string {
  return mapHeader(text, (header) => setCollageOverride(header, key, value));
}

/** Set or clear (null) one of a collage's own chosen settings (frame, frame colour, captions) on its header line. */
export function withChoice<K extends ChoiceKey>(text: string, key: K, value: ChoiceValue<K> | null): string {
  return mapHeader(text, (header) => setCollageChoice(header, key, value));
}

/**
 * Give a collage's chosen layout the overall shape `aspect` (the one that crops its images least) and
 * show it at exactly that shape: the height becomes 1, by clearing the override when the plugin default
 * is 1 and writing `pw:height=1` otherwise. An Auto collage, which fits itself, is left alone.
 */
export function fitLayoutShape(text: string, aspect: number, defaultHeight: number): string {
  const { header, rest } = splitHeader(text);
  if (!parseCollageHeader(header)?.templateId) return text;
  const height = setCollageOverride(header, "height", defaultHeight === 1 ? null : 1);
  return setHeaderAspect(height, aspect) + rest;
}

/**
 * Undo a fit: drop the collage's kept shape (`pw:aspect`) so a layout picked by hand goes back to its
 * designed shape. Height and the other settings stay. An Auto collage is left alone.
 */
export function useLayoutShape(text: string): string {
  const { header, rest } = splitHeader(text);
  if (!parseCollageHeader(header)?.templateId) return text;
  return setHeaderAspect(header, null) + rest;
}

/**
 * A collage callout as a plain auto-gallery: the header goes, the quote markers go, and the image
 * lines stay in order. Returns null when the callout holds anything but images (text would end up
 * inside the gallery's paragraph and stop it being a gallery), so no content is ever dropped.
 */
export function collageToGallery(text: string): string | null {
  const lines = text.split("\n");
  if (!isCollageHeader(lines[0])) return null;
  const out: string[] = [];
  for (const raw of lines.slice(1)) {
    if (isCollageHeader(raw)) continue; // a header left inside by joining two collages
    const line = raw.replace(/^\s*>\s?/, "");
    if (line.trim() === "") continue;
    if (!parseImageLine(line, true)) return null;
    out.push(line);
  }
  return out.length ? out.join("\n") : null;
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
export function convertPadding(into: "gallery" | "collage", prev: string | undefined, next: string | undefined): { pre: string; post: string } {
  const merges = prev !== undefined && (into === "gallery" ? prev.trim() !== "" : /^\s*>/.test(prev));
  return { pre: merges ? "\n" : "", post: blankAfter(next) };
}

/**
 * Replace the i-th image embed with a new one. The old embed's parameters are dropped on purpose:
 * a focus point or caption belongs to the old picture, not the new one.
 */
export function replaceEmbed(text: string, i: number, newEmbed: string): string {
  const spans = findEmbedSpans(text);
  if (i < 0 || i >= spans.length) return text;
  return text.slice(0, spans[i].from) + newEmbed + text.slice(spans[i].to);
}

/**
 * A single picture's embed with a new picture in it: `newEmbed`'s link, with the old embed's layout kept
 * (alignment, float width, shape, size and any other `pw:` parameter). The caption and focus point
 * describe the old picture, so they are dropped, as replaceEmbed does in a gallery.
 */
export function replaceKeepingLayout(oldEmbed: string, newEmbed: string): string {
  let kept: string[] = [];
  mapSegments(oldEmbed, (segments) => {
    kept = segments.filter((seg) => {
      const t = seg.trim();
      if (t === "" || /^pw:(caption|focus)(=|$)/i.test(t)) return false;
      return NOT_CAPTION.test(t);
    });
    return segments;
  });
  return mapSegments(newEmbed, () => kept);
}

/** Add an image as a new last line, quoted if the block is a callout. */
export function appendEmbed(text: string, newEmbed: string): string {
  if (!text) return newEmbed; // an empty gallery draft
  const lastLine = text.slice(text.lastIndexOf("\n") + 1);
  const prefix = /^\s*>/.test(lastLine) ? "> " : "";
  return `${text}\n${prefix}${newEmbed}`;
}

/**
 * Add an image at gap `at` (0 is before the first image, the image count or more is the end). An image
 * that starts its line gets the new one on a line of its own above it, with the same quote marker; one
 * that shares a line with the image before it gets the new one just before it on that line.
 */
export function insertEmbed(text: string, at: number, newEmbed: string): string {
  const spans = findEmbedSpans(text);
  if (at >= spans.length) return appendEmbed(text, newEmbed);
  const { from } = spans[Math.max(0, at)];
  const lead = text.slice(text.lastIndexOf("\n", from - 1) + 1, from);
  const sep = /^[\s>]*$/.test(lead) ? `\n${lead}` : " ";
  return text.slice(0, from) + newEmbed + sep + text.slice(from);
}

/**
 * Where image `from` ends up (its new index, for moveEmbed) when it is dropped in gap `gap` of `count`
 * images (gap g sits before image g; gap count is the end). Null when the drop would not move it: the
 * gaps on either side of the image itself, or a gap out of range.
 */
export function moveToGap(from: number, gap: number, count: number): number | null {
  if (from < 0 || from >= count || gap < 0 || gap > count) return null;
  const to = gap > from ? gap - 1 : gap;
  return to === from ? null : to;
}

/** Keep a caption to one line without characters that would break the embed's syntax. */
export function cleanCaption(caption: string): string {
  return caption.replace(/[\r\n|[\]]+/g, " ").replace(/\s+/g, " ").trim();
}

const NOT_CAPTION = /^(pw:|\d+(x\d+)?$)/i;

/**
 * Set, change or clear (null or empty) an embed's caption: the first text segment that is neither a
 * `pw:` parameter nor a width. The link itself is never touched.
 */
export function setEmbedCaption(embed: string, caption: string | null): string {
  const text = caption === null ? "" : cleanCaption(caption);
  // A bare number would be read as a width (by Obsidian too), so it is written as a parameter.
  const written = /^\d+(x\d+)?$/.test(text) ? `pw:caption=${text}` : text;
  const apply = (all: string[]): string[] => {
    const segments = all.filter((seg) => !/^\s*pw:caption=/i.test(seg));
    const i = segments.findIndex((seg) => seg.trim() !== "" && !NOT_CAPTION.test(seg.trim()));
    const rest = i === -1 ? segments.filter((seg) => seg.trim() !== "") : segments.filter((_, k) => k !== i && segments[k].trim() !== "");
    return written ? [written, ...rest] : rest;
  };
  return mapSegments(embed, apply);
}

/** Apply setEmbedCaption to the i-th image embed of a block of text. */
export function setCaptionOnEmbed(text: string, i: number, caption: string | null): string {
  const spans = findEmbedSpans(text);
  if (i < 0 || i >= spans.length) return text;
  return text.slice(0, spans[i].from) + setEmbedCaption(spans[i].text, caption) + text.slice(spans[i].to);
}

/**
 * Split one collage callout into several, in order, with the given numbers of images (each at least 1,
 * adding up to the collage's image count; a part with one image just shows that image). The first keeps the header's title, fold marker and own
 * settings; the others get a plain header with the same own settings. Every collage is Auto, since
 * a named template no longer matches the new counts. Blocks are separated by a blank line. Returns
 * null when the sizes do not fit, or when the callout holds anything but one image per line (text
 * would be lost), so nothing is ever dropped.
 */
export function splitCollage(text: string, sizes: number[]): string | null {
  const lines = text.split("\n");
  if (!isCollageHeader(lines[0])) return null;
  const body: string[] = [];
  for (const raw of lines.slice(1)) {
    if (isCollageHeader(raw)) continue; // a header left inside by joining two collages
    const line = raw.replace(/^\s*>\s?/, "");
    if (line.trim() === "") continue;
    if (!parseImageLine(line, true) || findEmbedSpans(line).length !== 1) return null;
    body.push(raw);
  }
  if (sizes.length < 2 || sizes.some((s) => s < 1) || sizes.reduce((a, b) => a + b, 0) !== body.length) return null;
  const meta = formatCollageMetadata({ ...headerOverrides(lines[0]), aspect: undefined });
  const plainHeader = collageHeaderLine(null, meta);
  const out: string[] = [];
  let at = 0;
  sizes.forEach((size, i) => {
    out.push([i === 0 ? setHeaderAspect(setTemplateId(lines[0], null), null) : plainHeader, ...body.slice(at, at + size)].join("\n"));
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
