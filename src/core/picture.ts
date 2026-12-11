// A single picture as the Picture dialog shows and edits it: its caption, alignment, float width, shape
// and focus point, read from its embed, and each change written back to the embed as plain markdown.
// Pure: the dialog (src/ui/pictureDialog.ts) only draws this and passes the rewritten embed to the note.
import { setEmbedAlign, setEmbedCaption, setEmbedFloatWidth, setEmbedParam, replaceKeepingLayout } from "./edit.ts";
import { floatWidth, FLOAT_WIDTH_PRESETS, type Align } from "./float.ts";
import { focusToPosition, focusToWrite, visibleFraction, type Point } from "./focus.ts";
import { cropAspect, cropChoice, findEmbedSpans, type EmbedParams } from "./params.ts";

/** Where a single picture's caption shows: only in the lightbox, or also underneath or over the picture. */
export type CaptionShow = "lightbox" | "under" | "overlay";

export interface PictureState {
  /** The link target as written (`moon-gate.jpg`). */
  target: string;
  caption: string;
  /** Where the caption shows in the note besides the lightbox (`pw:captions`). */
  captionShow: CaptionShow;
  align: Align | null;
  /** Width in percent of the column, only while floated. */
  width: number | null;
  /** The shape as the dialog's choices name it: "" for the picture's own, else `1:1` and so on. */
  shape: string;
  /** True when the shape was written by hand and is not one of the choices. */
  customShape: boolean;
  /** Width over height of the shape, or undefined for the picture's own. */
  shapeAspect: number | undefined;
  /** The focus point, the centre when none is written. */
  focus: Point;
}

/** The state of the picture in `embed` (one embed's text), or null if it is not an image embed. */
export function pictureState(embed: string, defaultWidth: number): PictureState | null {
  const span = findEmbedSpans(embed)[0];
  if (!span) return null;
  const p: EmbedParams = span.embed.params;
  const shape = cropChoice(p.crop);
  return {
    target: span.embed.target,
    caption: p.caption ?? "",
    captionShow: p.captions ?? "lightbox",
    align: p.float ?? (p.center ? "center" : null),
    width: p.float ? floatWidth(p, defaultWidth) : null,
    shape: shape.value,
    customShape: shape.custom,
    shapeAspect: cropAspect(p.crop),
    focus: p.focus ?? { x: 50, y: 50 },
  };
}

/** The widths offered for a floated picture: the presets, plus its own when it is not one of them. */
export function widthChoices(width: number | null): number[] {
  const all: number[] = [...FLOAT_WIDTH_PRESETS];
  if (width !== null && !all.includes(width)) all.push(width);
  return all.sort((a, b) => a - b);
}

export type PictureChange =
  | { kind: "caption"; value: string | null }
  | { kind: "captionShow"; value: CaptionShow }
  | { kind: "align"; value: Align | null }
  | { kind: "width"; value: number }
  | { kind: "shape"; value: string | null }
  | { kind: "focus"; value: Point }
  | { kind: "replace"; embed: string };

/** `embed` with one change made; the same text when the change changes nothing. */
export function changePicture(embed: string, change: PictureChange, defaultWidth: number): string {
  switch (change.kind) {
    case "caption": return setEmbedCaption(embed, change.value);
    case "captionShow": return setEmbedParam(embed, "captions", change.value === "lightbox" ? null : change.value);
    case "align": return setEmbedAlign(embed, change.value, defaultWidth);
    case "width": return setEmbedFloatWidth(embed, change.value);
    case "shape": return setEmbedParam(embed, "crop", change.value || null);
    case "focus": {
      const current = findEmbedSpans(embed)[0]?.embed.params.focus;
      const value = focusToWrite(change.value, current);
      return value === undefined ? embed : setEmbedParam(embed, "focus", value);
    }
    case "replace": return replaceKeepingLayout(embed, change.embed);
  }
}

/** The part of the picture a shape keeps, in percent of the picture's width and height. */
export interface CropFrame { left: number; top: number; width: number; height: number }

/**
 * Where the crop frame sits on the whole picture, for a picture of shape `imageAspect` cut to
 * `shapeAspect` with `focus` as centred as the crop allows (as the page shows it).
 */
export function cropFrame(focus: Point, imageAspect: number, shapeAspect: number): CropFrame {
  const v = visibleFraction(imageAspect, shapeAspect);
  const pos = focusToPosition(focus, imageAspect, shapeAspect);
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    left: round((1 - v.x) * pos.x),
    top: round((1 - v.y) * pos.y),
    width: round(v.x * 100),
    height: round(v.y * 100),
  };
}

/** The focus point for a press at (`x`, `y`) on a picture `width` by `height` pixels: that point, in percent. */
export function focusAt(x: number, y: number, width: number, height: number): Point {
  const pct = (n: number, of: number) => (of > 0 ? Math.min(100, Math.max(0, Math.round((n / of) * 100))) : 50);
  return { x: pct(x, width), y: pct(y, height) };
}
