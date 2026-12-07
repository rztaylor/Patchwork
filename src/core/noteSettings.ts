// Per-note gallery settings: properties in a note's frontmatter, beside `patchwork: false`, that give
// every gallery in that note its own gap, corner radius, row height, frame, frame colour or captions:
//   ---
//   patchwork-gap: 2
//   patchwork-frame: hairline
//   ---
// Anything not set follows the plugin-wide gallery settings. Images per row stays plugin-wide, since rows
// are fitted to the pictures' shapes, and collages keep their own header overrides. Without the plugin
// these are ordinary properties. Pure; no DOM, no Obsidian.
import { frontmatterLines } from "./frontmatter.ts";
import { FRAME_COLORS, FRAME_STYLES, GALLERY_CAPTIONS, roundTo, SETTING_RANGES, type FrameColor, type FrameStyle, type GalleryCaptions, type PatchworkSettings } from "./settings.ts";

/** The note property that turns Patchwork off for a note. */
export const NOTE_OFF_KEY = "patchwork";

/**
 * Whether a value of the `patchwork` property turns Patchwork off: false, or the text false, no or off
 * in any case (Obsidian keeps `no` and `off` as text). Anything else, or no value, leaves it on.
 */
export function isOffValue(v: unknown): boolean {
  if (v === false) return true;
  return typeof v === "string" && /^(false|no|off)$/i.test(v.trim());
}

/** Whether a note's parsed properties turn Patchwork off. The property name may be in any case. */
export function isOffProperties(fm: Record<string, unknown> | null | undefined): boolean {
  if (!fm) return false;
  return Object.keys(fm).some((k) => k.toLowerCase() === NOTE_OFF_KEY && isOffValue(fm[k]));
}

/** The simple `key: value` properties in a note's text, as written (quotes around a value removed). */
export function propertiesFromLines(lines: string[]): Record<string, string> {
  const fm: Record<string, string> = {};
  for (const line of frontmatterLines(lines)) {
    const m = /^([\w-]+)\s*:\s*(.*?)\s*(?:\s#.*)?$/.exec(line);
    if (m) fm[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return fm;
}

/**
 * Whether a note's text turns Patchwork off (Live Preview reads the lines, not the parsed properties,
 * and must follow edits at once). The same rule as `isOffProperties`.
 */
export function isDisabledByFrontmatter(lines: string[]): boolean {
  return isOffProperties(propertiesFromLines(lines));
}

export interface NoteGalleryOverrides {
  gap?: number;
  radius?: number;
  /** Height this note's gallery rows aim for (px). */
  rowHeight?: number;
  frame?: FrameStyle;
  frameColor?: FrameColor;
  /** Where this note's gallery captions show (PAT-75 spike). */
  galleryCaptions?: GalleryCaptions;
}

export type NoteGalleryKey = keyof NoteGalleryOverrides;

/** The property name for each setting. */
export const NOTE_KEYS: Record<NoteGalleryKey, string> = {
  gap: "patchwork-gap",
  radius: "patchwork-radius",
  frame: "patchwork-frame",
  frameColor: "patchwork-frame-color",
  galleryCaptions: "patchwork-captions",
  rowHeight: "patchwork-row-height",
};

const clampTo = (v: number, [lo, hi, step]: readonly [number, number, number]) =>
  roundTo(Math.min(hi, Math.max(lo, Math.round(v / step) * step)));

const number = (v: unknown, range: readonly [number, number, number]): number | undefined => {
  if (typeof v === "string" && v.trim() === "") return undefined;
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? clampTo(n, range) : undefined;
};

const choice = <T extends string>(list: readonly T[], v: unknown): T | undefined => {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return (list as readonly string[]).includes(s) ? (s as T) : undefined;
};

/** The gallery settings a note's properties set (Obsidian's parsed frontmatter). Bad values are ignored. */
export function noteGalleryOverrides(frontmatter: unknown): NoteGalleryOverrides {
  if (typeof frontmatter !== "object" || frontmatter === null) return {};
  const fm = frontmatter as Record<string, unknown>;
  const out: NoteGalleryOverrides = {};
  const gap = number(fm[NOTE_KEYS.gap], SETTING_RANGES.gap);
  const radius = number(fm[NOTE_KEYS.radius], SETTING_RANGES.radius);
  const rowHeight = number(fm[NOTE_KEYS.rowHeight], SETTING_RANGES.rowHeight);
  const frame = choice(FRAME_STYLES, fm[NOTE_KEYS.frame]);
  const frameColor = choice(FRAME_COLORS, fm[NOTE_KEYS.frameColor]);
  const captions = choice(GALLERY_CAPTIONS, fm[NOTE_KEYS.galleryCaptions]);
  if (captions !== undefined) out.galleryCaptions = captions;
  if (gap !== undefined) out.gap = gap;
  if (radius !== undefined) out.radius = radius;
  if (rowHeight !== undefined) out.rowHeight = rowHeight;
  if (frame !== undefined) out.frame = frame;
  if (frameColor !== undefined) out.frameColor = frameColor;
  return out;
}

/**
 * The same, read from the note's text (Live Preview has the lines, not the parsed frontmatter, and
 * must follow edits at once). Only simple `key: value` lines between the opening and closing `---`.
 */
export function noteGalleryOverridesFromLines(lines: string[]): NoteGalleryOverrides {
  return noteGalleryOverrides(propertiesFromLines(lines));
}

/** The plugin settings with a note's gallery values laid over them; the same object when the note sets none. */
export function withNoteGallery(settings: PatchworkSettings, o: NoteGalleryOverrides): PatchworkSettings {
  if (Object.keys(o).length === 0) return settings;
  return { ...settings, ...o };
}

/** Every note gallery setting. */
export const NOTE_GALLERY_KEYS = Object.keys(NOTE_KEYS) as NoteGalleryKey[];

/** Settings to save (a value) or return to the plugin default (null). */
export type NoteGalleryChange = readonly (readonly [NoteGalleryKey, number | string | null])[];

/** The change that returns every note gallery setting to the plugin default. */
export const CLEAR_NOTE_GALLERY: NoteGalleryChange = NOTE_GALLERY_KEYS.map((k) => [k, null] as const);

/** Write a change into a note's properties (Obsidian's frontmatter object, changed in place). */
export function applyNoteGalleryChange(fm: Record<string, unknown>, change: NoteGalleryChange): void {
  for (const [k, v] of change) {
    if (v === null) delete fm[NOTE_KEYS[k]];
    else fm[NOTE_KEYS[k]] = v;
  }
}

/** A note's gallery values with a change made, as the popover holds them until the properties are read again. */
export function withNoteGalleryChange(own: NoteGalleryOverrides, change: NoteGalleryChange): NoteGalleryOverrides {
  const next: Record<string, unknown> = { ...own };
  for (const [k, v] of change) {
    if (v === null) delete next[k];
    else next[k] = v;
  }
  return next as NoteGalleryOverrides;
}
