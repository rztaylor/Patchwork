// Pure: a picture's settings, read from the segments of its embed (`embedSegments.ts`) or the alt text
// Obsidian gives a drawn picture. No DOM, no Obsidian imports.
import type { CropRatio } from "./crop.ts";
import { FLOAT_WIDTH_RANGE, floatParts, floatWidthOf, readSegment } from "./embedSegments.ts";
import { clamp } from "./focus.ts";

export interface EmbedParams {
  caption?: string;
  /** Focal point in percent (0-100). */
  focus?: { x: number; y: number };
  /** Forced cell shape for auto-gallery rows (`pw:crop=16:9`), as written. */
  crop?: CropRatio;
  solo: boolean;
  /** Obsidian's own width parameter; ignored inside galleries and on floated pictures. */
  width?: number;
  /** Float this single picture to one side so the text beside it wraps (`pw:float`). */
  float?: "left" | "right";
  /** Width of a floated picture, percent of the column, already clamped to 20-60 (`pw:float=right,30`). */
  floatWidth?: number;
  /** Centre this single picture in the column (`pw:center`). Ignored on a picture that floats. */
  center?: true;
  /**
   * Show this single picture's caption in the note as well as the lightbox (`pw:captions`), styled as the
   * note's gallery captions. Ignored on pictures in a gallery or collage, whose block decides.
   */
  captions?: true;
}

/** A picture that never joins an auto-gallery: marked solo, floated or centred. */
export function standsAlone(p: EmbedParams): boolean {
  return p.solo || p.float !== undefined || p.center === true;
}

/** Parse the pipe-separated segments that follow the link target (or fill the alt text). */
export function parseParams(segments: string[]): EmbedParams {
  const out: EmbedParams = { solo: false };
  for (const raw of segments) {
    const seg = readSegment(raw);
    if (seg.kind === "empty") continue;
    if (seg.kind === "param") {
      const key = seg.key;
      const val = seg.value ?? "";
      if (key === "solo") out.solo = true;
      else if (key === "center") out.center = true;
      else if (key === "captions") out.captions = true;
      else if (key === "caption") { if (val) out.caption = val; }
      else if (key === "focus") {
        const f = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(val);
        if (f) out.focus = { x: clamp(+f[1], 0, 100), y: clamp(+f[2], 0, 100) };
      } else if (key === "crop") {
        const c = /^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/.exec(val);
        if (c && +c[1] > 0 && +c[2] > 0) out.crop = { w: +c[1], h: +c[2] };
      } else if (key === "float") {
        // pw:float=right or pw:float=right,30 (width in percent of the column; a bad width is ignored).
        const parts = floatParts(val);
        const side = parts.side.toLowerCase();
        if (side === "left" || side === "right") {
          out.float = side;
          const n = floatWidthOf(parts.width);
          if (n !== null) out.floatWidth = clamp(Math.round(n), ...FLOAT_WIDTH_RANGE);
        }
      }
      continue; // unknown and malformed pw: params are ignored, never shown as caption
    }
    if (seg.kind === "size") { out.width = seg.width; continue; }
    if (out.caption === undefined) out.caption = seg.text;
  }
  return out;
}

/** Parse the alt text Obsidian puts on a rendered <img> (e.g. "Caption|pw:focus=30,20"). */
export function parseAlt(alt: string): EmbedParams {
  return parseParams(alt.split("|"));
}
