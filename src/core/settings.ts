// The plugin's settings: shape, defaults, ranges and validation. Pure; no DOM, no Obsidian.
import { FLOAT_WIDTH_RANGE } from "./embedSegments.ts";
import { TRAY_ORDERS, type TrayOrder } from "./files.ts";

export interface PatchworkSettings {
  /** Which version of these settings was saved, so a changed default can reach settings saved before it. */
  settingsVersion: number;
  /** Master switch for the auto-gallery (consecutive image lines become justified rows). */
  enabled: boolean;
  /** Treat several images on one line as a gallery. */
  sameLine: boolean;
  /** Most images in one auto-gallery row. */
  maxPerRow: number;
  /** Height auto-gallery rows aim for (px); no row is taller than 1.6 times it. A note can set its own. */
  rowHeight: number;
  /** Auto-gallery gap between images (px) and corner radius (px). */
  gap: number;
  radius: number;
  /** Auto-gallery frame drawn inside each picture's edge, and its colour. */
  frame: FrameStyle;
  frameColor: FrameColor;
  /** Collage gap and corner radius (px). */
  collageGap: number;
  collageRadius: number;
  /** Collage frame and its colour; a collage can set its own. */
  collageFrame: FrameStyle;
  collageFrameColor: FrameColor;
  /** Click or tap an image in a gallery or collage to open the lightbox. */
  lightbox: boolean;
  /** Collage height multiplier: 1 keeps each collage's shape, below 1 is shorter, above 1 taller. */
  collageHeight: number;
  /** Lightbox caption font: one of the theme's fonts, or a font named in captionFontCustom. */
  captionFont: CaptionFont;
  captionFontCustom: string;
  /** Lightbox caption size, as a multiple of Obsidian's interface text size. */
  captionSize: number;
  /** Behind the caption: nothing (a text shadow), a pill around the text, or a band the width of the picture. */
  captionBackground: CaptionBackground;
  /** Caption text and background colours, #rrggbb; background opacity in percent. */
  captionColor: string;
  captionBgColor: string;
  captionBgOpacity: number;
  /** Default width of a floated picture (`pw:float`) without a width of its own, percent of the column. */
  floatWidth: number;
  /** Show a Patchwork button, which opens the picture menu, on pictures that can float or be centred, in Live Preview. */
  pictureButton: boolean;
  /** Cap the height of single pictures that have no size of their own, at display time. */
  limitHeight: boolean;
  /** That cap, in pixels. */
  maxHeight: number;
  /** Where gallery captions show: only in the lightbox, under each picture, or over its bottom edge. */
  galleryCaptions: GalleryCaptions;
  /** Where collage captions show by default: only in the lightbox, or over each cell's bottom edge. */
  collageCaptions: CollageCaptions;
  /** How a single picture marked pw:captions shows its caption in the note: under it or over its bottom edge. */
  singleCaptions: SingleCaptions;
  /** Size of captions shown in the note (over or under pictures), a multiple of the small interface text size. */
  noteCaptionSize: number;
  /** The order of the editor's image list, chosen in its sort menu; not shown in the settings tab. */
  trayOrder: TrayOrder;
}

export const CAPTION_FONTS = ["interface", "text", "monospace", "custom"] as const;
export type CaptionFont = (typeof CAPTION_FONTS)[number];
export const CAPTION_BACKGROUNDS = ["none", "pill", "band"] as const;
export type CaptionBackground = (typeof CAPTION_BACKGROUNDS)[number];
/** Where captions show in the note. Collages have no "under": their cells have fixed shapes. */
export const GALLERY_CAPTIONS = ["lightbox", "under", "overlay"] as const;
export type GalleryCaptions = (typeof GALLERY_CAPTIONS)[number];
export const COLLAGE_CAPTIONS = ["lightbox", "overlay"] as const;
export type CollageCaptions = (typeof COLLAGE_CAPTIONS)[number];
export const SINGLE_CAPTIONS = ["under", "overlay"] as const;
export type SingleCaptions = (typeof SINGLE_CAPTIONS)[number];
/** A frame drawn inside each picture's edge: none, a thin line, or a thick border. */
export const FRAME_STYLES = ["none", "hairline", "thick"] as const;
export type FrameStyle = (typeof FRAME_STYLES)[number];
/** Frame colours: a fixed selection, each tuned for light and dark themes in styles.css. */
export const FRAME_COLORS = ["auto", "white", "black", "grey", "accent"] as const;
export type FrameColor = (typeof FRAME_COLORS)[number];

/** The settings a gallery's rows are drawn from. A note can set its own for all but `maxPerRow`. */
const GALLERY_KEYS = ["maxPerRow", "rowHeight", "gap", "radius", "frame", "frameColor", "galleryCaptions"] as const;
export type GalleryRowSettings = Pick<PatchworkSettings, (typeof GALLERY_KEYS)[number]>;

/**
 * Those settings alone, taken out of the plugin's (or a note's). What draws a gallery is given only these,
 * so that what it remembers a drawn gallery by is everything the drawing can depend on.
 */
export function galleryRowSettings(s: GalleryRowSettings): GalleryRowSettings {
  const out: Partial<Record<keyof GalleryRowSettings, unknown>> = {};
  for (const key of GALLERY_KEYS) out[key] = s[key];
  return out as GalleryRowSettings;
}

/**
 * The settings version this build saves. 2 (PAT-132): "Also images on one line" became on by default,
 * and settings saved before it (no version) are switched on once, whatever they held.
 */
export const SETTINGS_VERSION = 2;

export const DEFAULT_SETTINGS: PatchworkSettings = {
  settingsVersion: SETTINGS_VERSION,
  enabled: true,
  sameLine: true,
  maxPerRow: 4,
  rowHeight: 240,
  gap: 8,
  radius: 8,
  frame: "none",
  frameColor: "auto",
  collageGap: 8,
  collageRadius: 8,
  collageFrame: "none",
  collageFrameColor: "auto",
  lightbox: true,
  collageHeight: 1,
  captionFont: "interface",
  captionFontCustom: "",
  captionSize: 1,
  captionBackground: "none",
  captionColor: "#ffffff",
  captionBgColor: "#000000",
  captionBgOpacity: 55,
  floatWidth: 40,
  pictureButton: true,
  limitHeight: false,
  maxHeight: 500,
  galleryCaptions: "lightbox",
  collageCaptions: "lightbox",
  singleCaptions: "under",
  noteCaptionSize: 1,
  trayOrder: "modified-new",
};

/** Allowed range of each numeric setting: [min, max, step]. */
export const SETTING_RANGES = {
  maxPerRow: [2, 8, 1],
  rowHeight: [120, 480, 20],
  gap: [0, 24, 1],
  radius: [0, 24, 1],
  collageGap: [0, 24, 1],
  collageRadius: [0, 24, 1],
  collageHeight: [0.5, 1.5, 0.1],
  captionSize: [0.75, 1.5, 0.05],
  captionBgOpacity: [0, 100, 5],
  floatWidth: [...FLOAT_WIDTH_RANGE, 5],
  maxHeight: [200, 1600, 20],
  noteCaptionSize: [0.7, 1.2, 0.05],
} as const;

/** Strip floating-point noise from a stepped value (0.1 + 0.2 style). */
export const roundTo = (v: number) => Math.round(v * 1000) / 1000;

type NumericKey = keyof typeof SETTING_RANGES;

const BOOLEANS = ["enabled", "sameLine", "lightbox", "pictureButton", "limitHeight"] as const;
const COLOURS = ["captionColor", "captionBgColor"] as const;

/** Longest custom font name kept. */
const FONT_NAME_MAX = 100;

/**
 * Keep a typed font name safe to drop into a CSS value: letters, digits, spaces, quotes, commas,
 * dots, hyphens and underscores only, so it can never close the declaration or add another.
 */
export function cleanFontName(raw: string): string {
  return raw.replace(/[^\p{L}\p{N} ,.'"_-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, FONT_NAME_MAX).trim();
}

/** A number kept in a setting's range and rounded to its step (`[lo, hi, step]`). */
export function clampToStep(v: number, [lo, hi, step]: readonly [number, number, number]): number {
  return roundTo(Math.min(hi, Math.max(lo, Math.round(v / step) * step)));
}

/** The entry of `list` that `v` names, ignoring case and spaces around it, or undefined when it names none. */
export function pickChoice<T extends string>(list: readonly T[], v: unknown): T | undefined {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return (list as readonly string[]).includes(s) ? (s as T) : undefined;
}

const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => pickChoice(list, v) ?? fallback;

/**
 * Turn whatever was saved (possibly from an older version, edited by hand or corrupt) into valid
 * settings: unknown keys are dropped, bad types fall back to the default, numbers are clamped and
 * rounded to their step.
 */
export function sanitizeSettings(raw: unknown): PatchworkSettings {
  const src = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const out: PatchworkSettings = { ...DEFAULT_SETTINGS };
  for (const key of BOOLEANS) if (typeof src[key] === "boolean") out[key] = src[key];
  // Saved before version 2: turn same-line galleries on once. Saving then records version 2, so
  // turning it off again sticks.
  const version = typeof src.settingsVersion === "number" ? src.settingsVersion : 1;
  if (version < 2) out.sameLine = true;
  for (const key of Object.keys(SETTING_RANGES) as NumericKey[]) {
    const v = src[key];
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    out[key] = clampToStep(v, SETTING_RANGES[key]);
  }
  out.captionFont = oneOf(CAPTION_FONTS, src.captionFont, DEFAULT_SETTINGS.captionFont);
  out.captionBackground = oneOf(CAPTION_BACKGROUNDS, src.captionBackground, DEFAULT_SETTINGS.captionBackground);
  for (const key of ["frame", "collageFrame"] as const) out[key] = oneOf(FRAME_STYLES, src[key], DEFAULT_SETTINGS[key]);
  for (const key of ["frameColor", "collageFrameColor"] as const) out[key] = oneOf(FRAME_COLORS, src[key], DEFAULT_SETTINGS[key]);
  out.galleryCaptions = oneOf(GALLERY_CAPTIONS, src.galleryCaptions, DEFAULT_SETTINGS.galleryCaptions);
  out.collageCaptions = oneOf(COLLAGE_CAPTIONS, src.collageCaptions, DEFAULT_SETTINGS.collageCaptions);
  out.singleCaptions = oneOf(SINGLE_CAPTIONS, src.singleCaptions, DEFAULT_SETTINGS.singleCaptions);
  out.trayOrder = oneOf(TRAY_ORDERS, src.trayOrder, DEFAULT_SETTINGS.trayOrder);
  if (typeof src.captionFontCustom === "string") out.captionFontCustom = cleanFontName(src.captionFontCustom);
  for (const key of COLOURS) {
    const v = src[key];
    if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) out[key] = v.toLowerCase();
  }
  return out;
}
