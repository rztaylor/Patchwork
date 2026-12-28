// The plugin's settings: shape, defaults, ranges and validation. Adding one takes its type here, a row in
// `SETTING_SPECS` and a row in settingsCatalog.ts; a missing row does not compile or fails a test.
// Pure; no DOM, no Obsidian.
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

/** A numeric setting's allowed values: [min, max, step]. */
export type SettingRange = readonly [number, number, number];

/** How a setting of type T is described: its default, and what a saved value must be to be kept. */
type SpecOf<T> = { default: T } & (
  [T] extends [boolean] ? { kind: "toggle" }
  : [T] extends [number] ? { kind: "number"; range: SettingRange } | { kind: "version" }
  : [string] extends [T] ? { kind: "font" | "colour" }
  : { kind: "choice"; choices: readonly T[] }
);

/**
 * Every setting, once: its default and what it may hold. The defaults, the ranges and the check of
 * saved settings all come from this table, and it must have a row for every key of `PatchworkSettings`
 * to compile, so a setting cannot be saved and then dropped on load because one list missed it.
 */
export const SETTING_SPECS = {
  settingsVersion: { kind: "version", default: SETTINGS_VERSION },
  enabled: { kind: "toggle", default: true },
  sameLine: { kind: "toggle", default: true },
  maxPerRow: { kind: "number", default: 4, range: [2, 8, 1] },
  rowHeight: { kind: "number", default: 240, range: [120, 480, 20] },
  gap: { kind: "number", default: 8, range: [0, 24, 1] },
  radius: { kind: "number", default: 8, range: [0, 24, 1] },
  frame: { kind: "choice", default: "none", choices: FRAME_STYLES },
  frameColor: { kind: "choice", default: "auto", choices: FRAME_COLORS },
  collageGap: { kind: "number", default: 8, range: [0, 24, 1] },
  collageRadius: { kind: "number", default: 8, range: [0, 24, 1] },
  collageFrame: { kind: "choice", default: "none", choices: FRAME_STYLES },
  collageFrameColor: { kind: "choice", default: "auto", choices: FRAME_COLORS },
  lightbox: { kind: "toggle", default: true },
  collageHeight: { kind: "number", default: 1, range: [0.5, 1.5, 0.1] },
  captionFont: { kind: "choice", default: "interface", choices: CAPTION_FONTS },
  captionFontCustom: { kind: "font", default: "" },
  captionSize: { kind: "number", default: 1, range: [0.75, 1.5, 0.05] },
  captionBackground: { kind: "choice", default: "none", choices: CAPTION_BACKGROUNDS },
  captionColor: { kind: "colour", default: "#ffffff" },
  captionBgColor: { kind: "colour", default: "#000000" },
  captionBgOpacity: { kind: "number", default: 55, range: [0, 100, 5] },
  floatWidth: { kind: "number", default: 40, range: [...FLOAT_WIDTH_RANGE, 5] },
  pictureButton: { kind: "toggle", default: true },
  limitHeight: { kind: "toggle", default: false },
  maxHeight: { kind: "number", default: 500, range: [200, 1600, 20] },
  galleryCaptions: { kind: "choice", default: "lightbox", choices: GALLERY_CAPTIONS },
  collageCaptions: { kind: "choice", default: "lightbox", choices: COLLAGE_CAPTIONS },
  singleCaptions: { kind: "choice", default: "under", choices: SINGLE_CAPTIONS },
  noteCaptionSize: { kind: "number", default: 1, range: [0.7, 1.2, 0.05] },
  trayOrder: { kind: "choice", default: "modified-new", choices: TRAY_ORDERS },
} as const satisfies { [K in keyof PatchworkSettings]: SpecOf<PatchworkSettings[K]> };

type Key = keyof PatchworkSettings;
type Spec = (typeof SETTING_SPECS)[Key];
type NumericKey = { [K in Key]: (typeof SETTING_SPECS)[K] extends { kind: "number" } ? K : never }[Key];

const KEYS = Object.keys(SETTING_SPECS) as Key[];

export const DEFAULT_SETTINGS = Object.fromEntries(KEYS.map((key) => [key, SETTING_SPECS[key].default])) as unknown as PatchworkSettings;

/** Allowed range of each numeric setting: [min, max, step]. */
export const SETTING_RANGES = Object.fromEntries(
  KEYS.flatMap((key) => { const spec: Spec = SETTING_SPECS[key]; return spec.kind === "number" ? [[key, spec.range]] : []; }),
) as { readonly [K in NumericKey]: SettingRange };

/** Strip floating-point noise from a stepped value (0.1 + 0.2 style). */
export const roundTo = (v: number) => Math.round(v * 1000) / 1000;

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

/** A saved value as its setting keeps it, or undefined when the setting cannot hold it. */
function kept(spec: Spec, v: unknown): unknown {
  switch (spec.kind) {
    case "toggle": return typeof v === "boolean" ? v : undefined;
    case "number": return typeof v === "number" && Number.isFinite(v) ? clampToStep(v, spec.range) : undefined;
    case "choice": return pickChoice(spec.choices as readonly string[], v);
    case "font": return typeof v === "string" ? cleanFontName(v) : undefined;
    case "colour": return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined;
    // The version saved is always this build's: an older one is only read, below.
    case "version": return undefined;
  }
}

/**
 * Turn whatever was saved (possibly from an older version, edited by hand or corrupt) into valid
 * settings: unknown keys are dropped, bad types fall back to the default, numbers are clamped and
 * rounded to their step.
 */
export function sanitizeSettings(raw: unknown): PatchworkSettings {
  const src = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const out: PatchworkSettings = { ...DEFAULT_SETTINGS };
  for (const key of KEYS) {
    const value = kept(SETTING_SPECS[key], src[key]);
    if (value !== undefined) (out as unknown as Record<Key, unknown>)[key] = value;
  }
  // Saved before version 2: turn same-line galleries on once. Saving then records version 2, so
  // turning it off again sticks.
  const version = typeof src.settingsVersion === "number" ? src.settingsVersion : 1;
  if (version < 2) out.sameLine = true;
  return out;
}
