// Per-note gallery settings: properties in a note's frontmatter, beside `patchwork: false`, that give
// every gallery in that note its own gap, corner radius, row height, frame, frame colour or captions:
//   ---
//   patchwork-gap: 2
//   patchwork-frame: hairline
//   ---
// Anything not set follows the plugin-wide gallery settings. Images per row stays plugin-wide, since rows
// are fitted to the pictures' shapes, and collages keep their own header overrides. Without the plugin
// these are ordinary properties. Pure; no DOM, no Obsidian.
import { FRAME_COLORS, FRAME_STYLES, GALLERY_CAPTIONS, roundTo, SETTING_RANGES, type FrameColor, type FrameStyle, type GalleryCaptions, type PatchworkSettings } from "./settings.ts";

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
  if (lines.length === 0 || lines[0].trim() !== "---") return {};
  const wanted = new Set(Object.values(NOTE_KEYS));
  const fm: Record<string, string> = {};
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") break;
    const m = /^([\w-]+)\s*:\s*(.*?)\s*(?:\s#.*)?$/.exec(lines[i]);
    if (!m || !wanted.has(m[1])) continue;
    fm[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return noteGalleryOverrides(fm);
}

/** The plugin settings with a note's gallery values laid over them; the same object when the note sets none. */
export function withNoteGallery(settings: PatchworkSettings, o: NoteGalleryOverrides): PatchworkSettings {
  if (Object.keys(o).length === 0) return settings;
  return { ...settings, ...o };
}
