// Pure helpers that change one picture's embed: its Patchwork settings, alignment, float width,
// caption, and the embed it becomes in a collage, in a gallery or when its picture is replaced. Every change goes
// through the link grammar in embed.ts and the segments in embedSegments.ts. No DOM, no Obsidian imports.
import { type EmbedSpan, findEmbedSpans, mapSegments, segmentsOf } from "./embed.ts";
import { addBeforeSize, floatParts, floatWidthOf, isParam, isSize, isText, readSegment } from "./embedSegments.ts";

/**
 * Add, replace or remove a `pw:` parameter on one image embed, leaving the link itself untouched.
 * value null removes it; "" writes a bare flag (`pw:solo`); anything else writes `pw:key=value`.
 */
export function setEmbedParam(embed: string, key: string, value: string | null): string {
  const k = key.toLowerCase();
  return mapSegments(embed, (segments) => {
    const kept = segments.filter((seg) => !isParam(seg, k));
    if (value === null) return kept;
    return addBeforeSize(kept, value === "" ? `pw:${key}` : `pw:${key}=${value}`);
  });
}

export const isFloat = (seg: string) => isParam(seg, "float");

export const isCenter = (seg: string) => isParam(seg, "center");

export const floatOf = (seg: string) => floatParts(readParamValue(seg));

export const readParamValue = (seg: string) => { const s = readSegment(seg); return s.kind === "param" ? s.value ?? "" : ""; };

/**
 * Float an embed left or right, or stop floating it (null). A new float gets the default width
 * (`pw:float=right,40`); a float that has a width keeps it and only changes side; the side it already
 * has changes nothing. The parameter stays where it was among the others; the link and the rest are
 * untouched.
 */
export function setEmbedFloat(embed: string, side: "left" | "right" | null, defaultWidth: number): string {
  return mapSegments(embed, (segments) => {
    const at = segments.findIndex(isFloat);
    const rest = segments.filter((seg, k) => k === at || !isFloat(seg));
    if (side === null) return rest.filter((seg) => !isFloat(seg));
    const was = at < 0 ? { side: "", width: "" } : floatOf(segments[at]);
    if (was.side.toLowerCase() === side) return segments;
    const value = `pw:float=${side},${floatWidthOf(was.width) !== null ? was.width : defaultWidth}`;
    if (at >= 0) return rest.map((seg) => (isFloat(seg) ? value : seg));
    return addBeforeSize(rest, value);
  });
}

/**
 * Set the width of a floated embed (`pw:float=right,33`), keeping its side and everything else. An
 * embed that is not floated is returned unchanged.
 */
export function setEmbedFloatWidth(embed: string, width: number): string {
  return mapSegments(embed, (segments) => segments.map((seg) => {
    if (!isFloat(seg)) return seg;
    const { side } = floatOf(seg);
    return side ? `pw:float=${side},${width}` : seg;
  }));
}

/**
 * Give an embed one alignment: float it left or right (setEmbedFloat), centre it (`pw:center`), or
 * neither (null). Choosing one removes the other, so a picture never carries both; a picture already
 * aligned as asked is returned unchanged. The link and the other parameters are kept. `pw:center` goes
 * before a size at the end, which must stay last for Obsidian to read it (a centred picture keeps its size).
 */
export function setEmbedAlign(embed: string, align: "left" | "right" | "center" | null, defaultWidth: number): string {
  if (align === "center") {
    return mapSegments(embed, (segments) => {
      const kept = segments.filter((seg) => !isFloat(seg));
      return kept.some(isCenter) ? kept : addBeforeSize(kept, "pw:center");
    });
  }
  return setEmbedFloat(mapSegments(embed, (segments) => segments.filter((seg) => !isCenter(seg))), align, defaultWidth);
}

/**
 * An embed as it goes into a collage (PAT-156): without `pw:float`, `pw:center` or Obsidian's size,
 * which do nothing there. The link, caption and other parameters (crop, focus) are kept.
 */
export function embedForCollage(embed: string): string {
  return mapSegments(embed, (segments) => {
    const kept = segments.filter((seg) => !isFloat(seg) && !isCenter(seg));
    return kept.length && isSize(kept[kept.length - 1]) ? kept.slice(0, -1) : kept;
  });
}

/**
 * An embed as it joins a gallery by a drag (PAT-184): without `pw:float` (and its width), `pw:center`
 * or `pw:solo`, which would keep it out of the gallery. Everything else (caption, crop, focus, size) stays.
 */
export function embedForGallery(embed: string): string {
  return mapSegments(embed, (segments) => segments.filter((seg) => !isFloat(seg) && !isCenter(seg) && !isParam(seg, "solo")));
}

/** Apply setEmbedParam to the i-th image embed of a block of text. */
export function setParamOnEmbed(text: string, i: number, key: string, value: string | null): string {
  const spans: EmbedSpan[] = findEmbedSpans(text);
  if (i < 0 || i >= spans.length) return text;
  const { from, to, text: old } = spans[i];
  return text.slice(0, from) + setEmbedParam(old, key, value) + text.slice(to);
}

/**
 * A single picture's embed with a new picture in it: `newEmbed`'s link, with the old embed's layout kept
 * (alignment, float width, shape, size and any other `pw:` parameter). The caption and focus point
 * describe the old picture, so they are dropped, as replaceEmbed does in a gallery.
 */
export function replaceKeepingLayout(oldEmbed: string, newEmbed: string): string {
  const kept = segmentsOf(oldEmbed).filter((seg) => {
    const s = readSegment(seg);
    return s.kind === "size" || (s.kind === "param" && s.key !== "caption" && s.key !== "focus");
  });
  return mapSegments(newEmbed, () => kept);
}

/** Keep a caption to one line without characters that would break the embed's syntax. */
export function cleanCaption(caption: string): string {
  return caption.replace(/[\r\n|[\]]+/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Set, change or clear (null or empty) an embed's caption: the first text segment that is neither a
 * `pw:` parameter nor a width. The link itself is never touched.
 */
export function setEmbedCaption(embed: string, caption: string | null): string {
  const text = caption === null ? "" : cleanCaption(caption);
  // A bare number would be read as a width (by Obsidian too), and `pw:…` as a setting, so either is written as a parameter.
  const written = text && !isText(text) ? `pw:caption=${text}` : text;
  const apply = (all: string[]): string[] => {
    const segments = all.filter((seg) => !isParam(seg, "caption"));
    const i = segments.findIndex(isText);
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
