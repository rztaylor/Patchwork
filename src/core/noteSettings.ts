// Per-note gallery settings: properties in a note's frontmatter, beside `patchwork: false`, that give
// every gallery in that note its own gap, corner radius, row height, frame, frame colour or captions:
//   ---
//   patchwork-gap: 2
//   patchwork-frame: hairline
//   ---
// Anything not set follows the plugin-wide gallery settings. Images per row stays plugin-wide, since rows
// are fitted to the pictures' shapes, and collages keep their own header overrides. Without the plugin
// these are ordinary properties. Also whether a note turns Patchwork off, one rule for both views.
// Adding a setting takes what a collage's own does (overrides.ts), with its field in `NOTE_FIELDS`.
// Pure; no DOM, no Obsidian.
import { frontmatterLines } from "./frontmatter.ts";
import { clampToStep, FRAME_COLORS, FRAME_STYLES, GALLERY_CAPTIONS, pickChoice, SETTING_RANGES, type FrameColor, type FrameStyle, type GalleryCaptions, type PatchworkSettings, type SettingRange } from "./settings.ts";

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
export function propertiesFromLines(lines: readonly string[]): Record<string, string> {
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
export function isDisabledByFrontmatter(lines: readonly string[]): boolean {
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

/** Class on a note's editor or rendered section when the note turns Patchwork off (`patchwork: false`). */
export const NOTE_OFF_CLASS = "patchwork-off";

export type NoteGalleryKey = keyof NoteGalleryOverrides;

type Spec<T> = { property: string } & ({ kind: "number"; range: SettingRange } | { kind: "choice"; choices: readonly T[] });

/**
 * Every note gallery setting, once: the property that holds it and what it may be. Each lies over the
 * plugin setting of the same name, so its range or choices are that setting's.
 */
const SPECS = {
  gap: { property: "patchwork-gap", kind: "number", range: SETTING_RANGES.gap },
  radius: { property: "patchwork-radius", kind: "number", range: SETTING_RANGES.radius },
  frame: { property: "patchwork-frame", kind: "choice", choices: FRAME_STYLES },
  frameColor: { property: "patchwork-frame-color", kind: "choice", choices: FRAME_COLORS },
  galleryCaptions: { property: "patchwork-captions", kind: "choice", choices: GALLERY_CAPTIONS },
  rowHeight: { property: "patchwork-row-height", kind: "number", range: SETTING_RANGES.rowHeight },
} as const satisfies { [K in NoteGalleryKey]-?: Spec<NonNullable<NoteGalleryOverrides[K]>> };

/** Every note gallery setting. */
export const NOTE_GALLERY_KEYS = Object.keys(SPECS) as NoteGalleryKey[];

/** The property name for each setting. */
export const NOTE_KEYS = Object.fromEntries(NOTE_GALLERY_KEYS.map((key) => [key, SPECS[key].property])) as Record<NoteGalleryKey, string>;

const number = (v: unknown, range: SettingRange): number | undefined => {
  if (typeof v === "string" && v.trim() === "") return undefined;
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? clampToStep(n, range) : undefined;
};

/** The gallery settings a note's properties set (Obsidian's parsed frontmatter). Bad values are ignored. */
export function noteGalleryOverrides(frontmatter: unknown): NoteGalleryOverrides {
  if (typeof frontmatter !== "object" || frontmatter === null) return {};
  const fm = frontmatter as Record<string, unknown>;
  const out: Partial<Record<NoteGalleryKey, string | number>> = {};
  for (const key of NOTE_GALLERY_KEYS) {
    const spec: (typeof SPECS)[NoteGalleryKey] = SPECS[key];
    const value = spec.kind === "number" ? number(fm[spec.property], spec.range) : pickChoice(spec.choices as readonly string[], fm[spec.property]);
    if (value !== undefined) out[key] = value;
  }
  return out as NoteGalleryOverrides;
}

/**
 * The same, read from the note's text (Live Preview has the lines, not the parsed frontmatter, and
 * must follow edits at once). Only simple `key: value` lines between the opening and closing `---`.
 */
export function noteGalleryOverridesFromLines(lines: readonly string[]): NoteGalleryOverrides {
  return noteGalleryOverrides(propertiesFromLines(lines));
}

/** The plugin settings with a note's gallery values laid over them; the same object when the note sets none. */
export function withNoteGallery(settings: PatchworkSettings, o: NoteGalleryOverrides): PatchworkSettings {
  if (Object.keys(o).length === 0) return settings;
  return { ...settings, ...o };
}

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
  return next;
}
