// Floated, centred and cropped single pictures (pw:float, pw:center, pw:crop): which pictures may be
// aligned, how wide a float is, whether a column has room for text beside it, how a cropped picture is
// framed, and which picture the alignment commands act on. Pure; no DOM, no Obsidian imports.
import { setEmbedAlign, setEmbedFloatWidth } from "./embedEdit.ts";
import { focusToPosition, type Point } from "./focus.ts";
import { editorBodyStart } from "./frontmatter.ts";
import { shownCaption } from "./caption.ts";
import type { SingleCaptions } from "./settings.ts";
import { BLOCK_BOUNDARY, fenceTracker, findEmbedSpans, findImageRuns, type EmbedParams } from "./params.ts";

/** Smallest and largest width of a floated picture, in percent of the column. */
export { FLOAT_WIDTH_RANGE } from "./embedSegments.ts";
import { FLOAT_WIDTH_RANGE } from "./embedSegments.ts";
/** Text width, in em, that must be left beside a floated picture; less and it is not floated. */
export const READABLE_LINE_EM = 16;
/** Gap between a floated picture and the text beside it, in em (styles.css uses the same). */
export const FLOAT_GAP_EM = 1;

/** The floated width in percent: the picture's own width (`pw:float=right,30`), else the plugin default, clamped. */
export function floatWidth(params: EmbedParams, defaultWidth: number): number {
  const [lo, hi] = FLOAT_WIDTH_RANGE;
  return Math.min(hi, Math.max(lo, params.floatWidth ?? defaultWidth));
}

/**
 * True when a picture `widthPercent` wide still leaves a readable line beside it in a column
 * `columnPx` wide, with text `emPx` high. One rule for phones, narrow panes and paper.
 */
export function floatFits(columnPx: number, widthPercent: number, emPx: number): boolean {
  if (!(columnPx > 0) || !(emPx > 0)) return false;
  const beside = columnPx * (1 - widthPercent / 100) - FLOAT_GAP_EM * emPx;
  return beside >= READABLE_LINE_EM * emPx;
}

export interface FloatLine {
  /** Zero-based line of the note. */
  line: number;
  /** Where the embed sits on that line (character offsets). */
  from: number;
  to: number;
  side: "left" | "right";
  /** Percent of the column. */
  width: number;
}

/** Lines that start a list item or a quote; lines after them in the same paragraph belong to them. */
const CONTAINER_START = /^\s{0,3}([-*+]\s|\d+[.)]\s|>)/;

/** How a single picture is aligned: floated to a side, or centred. */
export type Align = "left" | "right" | "center";

/** A picture that may float or be centred, aligned or not: what the picture menu and commands align. */
export interface FloatablePicture extends Omit<FloatLine, "side"> {
  side: "left" | "right" | undefined;
  /** `pw:center` is written. A float wins over it on screen. */
  center: boolean;
  /** `pw:crop` is written: the picture is shown at that shape (only set when it is). */
  crop?: SingleCrop;
  /** The caption to show in the note: only set when `pw:captions` is written and there is a caption. */
  caption?: string;
}

/** A single picture's caption as the note shows it: underneath or over the picture (`pw:captions`). */
export interface SingleCaption { mode: SingleCaptions; text: string }

/** The caption a single picture shows in the note, or undefined when it shows none (only the lightbox has it). */
export function singleCaptionOf(params: EmbedParams): string | undefined {
  const text = shownCaption(params.caption);
  return params.captions && text ? text : undefined;
}

/**
 * A single picture's crop (`pw:crop=W:H`): the shape it is shown at, covering it, and the point kept in
 * view (`pw:focus`, default the centre). A picture without `pw:crop` keeps its own shape.
 */
export interface SingleCrop {
  /** The shape as a CSS `aspect-ratio` value (`3 / 2`). */
  ratio: string;
  /** Width over height. */
  aspect: number;
  focus: Point;
}

/** The crop a single picture is shown with, or undefined when it has none. */
export function singleCropOf(params: EmbedParams): SingleCrop | undefined {
  const c = params.crop;
  if (!c || !(c.w > 0) || !(c.h > 0)) return undefined;
  return { ratio: `${c.w} / ${c.h}`, aspect: c.w / c.h, focus: params.focus ?? { x: 50, y: 50 } };
}

/**
 * The CSS `object-position` that keeps a cropped picture's focus point as centred as the crop allows,
 * for an image of shape `imageAspect` (width / height). Until the image is loaded (no shape yet) the
 * centre is used.
 */
export function cropPosition(crop: SingleCrop, imageAspect: number): string {
  const p = imageAspect > 0 ? focusToPosition(crop.focus, imageAspect, crop.aspect) : { x: 50, y: 50 };
  const r = (n: number) => Math.round(n * 100) / 100;
  return `${r(p.x)}% ${r(p.y)}%`;
}

/**
 * The places a single picture may not float, be centred or be cropped (PAT-169): in a list, quote, callout,
 * table or link, or in a gallery or collage. `findFloatablePictures` keeps to them in the note's text;
 * each view maps every place to the elements it draws for it (`NoFloatSelectors`), so both views agree.
 */
export const NO_FLOAT_PLACES = ["list", "quote", "callout", "table", "link", "gallery", "collage"] as const;
export type NoFloatPlace = (typeof NO_FLOAT_PLACES)[number];

/** A view's elements for each place a picture may not float; the type makes a view name them all. */
export type NoFloatSelectors = Record<NoFloatPlace, string>;

/** One selector matching every place in `selectors`, for `closest`. */
export function noFloatSelector(selectors: NoFloatSelectors): string {
  return NO_FLOAT_PLACES.map((p) => selectors[p]).join(", ");
}

/** The alignment a picture shows: its float, else centred, else none. */
export const alignOf = (p: FloatablePicture): Align | undefined => p.side ?? (p.center ? "center" : undefined);

/**
 * Every floated picture that may float: an image embed with `pw:float=left|right` on a top-level
 * paragraph line. Not in frontmatter, fenced or indented code, lists, quotes (so not in callouts
 * or collages), tables, or inside a link.
 */
export function findFloatLines(lines: string[], defaultWidth: number): FloatLine[] {
  return findFloatablePictures(lines, defaultWidth, null)
    .filter((p): p is FloatablePicture & FloatLine => p.side !== undefined)
    .map(({ center: _center, crop: _crop, caption: _caption, ...line }) => line);
}

/**
 * Every picture that may float, whether it does or not (see findFloatLines for where). With
 * `galleries` (auto-gallery on), pictures that form an auto-gallery are left out: they are not single.
 */
export function findFloatablePictures(lines: readonly string[], defaultWidth: number, galleries: { sameLine: boolean } | null): FloatablePicture[] {
  const inGallery = new Set<number>();
  if (galleries) {
    for (const run of findImageRuns(lines, galleries.sameLine)) {
      for (let l = run.startLine; l <= run.endLine; l++) inGallery.add(l);
    }
  }
  const out: FloatablePicture[] = [];
  const fence = fenceTracker();
  let inContainer = false;
  for (let i = editorBodyStart(lines); i < lines.length; i++) {
    const text = lines[i];
    if (fence.line(text) || fence.open) continue;
    if (text.trim() === "") { inContainer = false; continue; }
    if (BLOCK_BOUNDARY.test(text)) { inContainer = CONTAINER_START.test(text); continue; }
    // Indented lines are list content or code; unindented lines after a list item or quote are its lazy continuation.
    if (inContainer || /^\s/.test(text) || inGallery.has(i)) continue;
    for (const span of findEmbedSpans(text)) {
      if (text[span.from - 1] === "[" && text.startsWith("](", span.to)) continue;
      const { params } = span.embed;
      const crop = singleCropOf(params);
      const caption = singleCaptionOf(params);
      out.push({ line: i, from: span.from, to: span.to, side: params.float, center: params.center === true, width: floatWidth(params, defaultWidth), ...(crop ? { crop } : {}), ...(caption ? { caption } : {}) });
    }
  }
  return out;
}

/** The picture on `line` under the cursor at `ch`, or the only one on that line. */
export function floatableAt<T extends { line: number; from: number; to: number }>(pictures: readonly T[], line: number, ch: number): T | undefined {
  const onLine = pictures.filter((p) => p.line === line);
  if (onLine.length === 1) return onLine[0];
  return onLine.find((p) => ch >= p.from && ch <= p.to);
}

/** A change to one line of the note: replace characters `from` to `to` with `insert`. */
export interface LineEdit { line: number; from: number; to: number; insert: string }

/**
 * Float the picture at `line`, `ch` left or right, centre it, or neither (null): the edit to make, or
 * null when no picture there can be aligned or it is already as asked.
 */
export function alignEditAt(
  lines: string[], line: number, ch: number, align: Align | null, defaultWidth: number, galleries: { sameLine: boolean } | null,
): LineEdit | null {
  const picture = floatableAt(findFloatablePictures(lines, defaultWidth, galleries), line, ch);
  if (!picture) return null;
  const old = lines[line].slice(picture.from, picture.to);
  const insert = setEmbedAlign(old, align, defaultWidth);
  return insert === old ? null : { line, from: picture.from, to: picture.to, insert };
}

/** Widths offered for a floated picture, in percent. Any width in FLOAT_WIDTH_RANGE may be typed by hand. */
export const FLOAT_WIDTH_PRESETS = [25, 33, 40, 50] as const;

/** One alignment or width choice for a picture: whether it is the current one, and the edit it makes (null: none). */
export interface AlignChoice<T> { value: T; current: boolean; edit: LineEdit | null }

/** What the picture menu offers to align a picture and size its float. */
export interface AlignChoices {
  align: AlignChoice<Align | null>[];
  /** Only for a floated picture: the presets, plus its own width when it is not one of them. */
  width: AlignChoice<number>[];
}

/**
 * The alignment and width choices for the picture `index` (counted among the embeds on its line) on
 * `line`, or null when that picture cannot be aligned (in a gallery, list, quote, table or link).
 */
export function alignChoicesAt(
  lines: string[], line: number, index: number, defaultWidth: number, galleries: { sameLine: boolean } | null,
): AlignChoices | null {
  const span = findEmbedSpans(lines[line] ?? "")[index];
  if (!span) return null;
  const picture = findFloatablePictures(lines, defaultWidth, galleries).find((p) => p.line === line && p.from === span.from);
  if (!picture) return null;
  const now = alignOf(picture) ?? null;
  const old = lines[line].slice(picture.from, picture.to);
  const lineEdit = (insert: string): LineEdit | null => (insert === old ? null : { line, from: picture.from, to: picture.to, insert });
  const align = (["left", "center", "right", null] as const).map((value) => ({
    value, current: value === now, edit: lineEdit(setEmbedAlign(old, value, defaultWidth)),
  }));
  const widths: number[] = [...FLOAT_WIDTH_PRESETS];
  if (picture.side && !widths.includes(picture.width)) widths.push(picture.width);
  const width = picture.side
    ? widths.sort((a, b) => a - b).map((value) => ({ value, current: value === picture.width, edit: value === picture.width ? null : lineEdit(setEmbedFloatWidth(old, value)) }))
    : [];
  return { align, width };
}

/**
 * Which pictures count as a gallery when deciding what may float: null while galleries are off (every
 * picture is single), else the same-line setting. The float commands and Live Preview both ask this.
 */
export function galleriesWhenOn(s: { enabled: boolean; sameLine: boolean }): { sameLine: boolean } | null {
  return s.enabled ? { sameLine: s.sameLine } : null;
}

/**
 * The width of the space beside a floated picture, as a percentage of the picture's own width (the hint
 * that shows where text wraps sits inside the picture): a picture `width`% of the column leaves the rest.
 */
export function floatHintWidth(width: number): number {
  return Math.round(((100 - width) / width) * 100000) / 1000;
}
