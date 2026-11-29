// The plugin's settings: shape, defaults, ranges and validation. Pure; no DOM, no Obsidian.

export interface PatchworkSettings {
  /** Master switch for the auto-gallery (consecutive image lines become justified rows). */
  enabled: boolean;
  /** Treat several images on one line as a gallery. */
  sameLine: boolean;
  /** Auto-gallery row height multiplier: 1 is the standard height, below 1 shorter, above 1 taller. */
  rowHeight: number;
  /** Most images in one auto-gallery row. */
  maxPerRow: number;
  /** Auto-gallery gap between images (px) and corner radius (px). */
  gap: number;
  radius: number;
  /** Collage gap and corner radius (px). */
  collageGap: number;
  collageRadius: number;
  /** Click or tap an image in a gallery or collage to open the lightbox. */
  lightbox: boolean;
  /** Collage height multiplier: 1 keeps each collage's shape, below 1 is shorter, above 1 taller. */
  collageHeight: number;
}

export const DEFAULT_SETTINGS: PatchworkSettings = {
  enabled: true,
  sameLine: false,
  rowHeight: 1,
  maxPerRow: 4,
  gap: 6,
  radius: 4,
  collageGap: 4,
  collageRadius: 6,
  lightbox: true,
  collageHeight: 1,
};

/** Allowed range of each numeric setting: [min, max, step]. */
export const SETTING_RANGES = {
  rowHeight: [0.5, 2, 0.1],
  maxPerRow: [2, 8, 1],
  gap: [0, 24, 1],
  radius: [0, 24, 1],
  collageGap: [0, 24, 1],
  collageRadius: [0, 24, 1],
  collageHeight: [0.5, 2, 0.1],
} as const;

/** Strip floating-point noise from a stepped value (0.1 + 0.2 style). */
export const roundTo = (v: number) => Math.round(v * 1000) / 1000;

type NumericKey = keyof typeof SETTING_RANGES;

const BOOLEANS = ["enabled", "sameLine", "lightbox"] as const;

/**
 * Turn whatever was saved (possibly from an older version, edited by hand or corrupt) into valid
 * settings: unknown keys are dropped, bad types fall back to the default, numbers are clamped and
 * rounded to their step.
 */
export function sanitizeSettings(raw: unknown): PatchworkSettings {
  const src = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const out: PatchworkSettings = { ...DEFAULT_SETTINGS };
  for (const key of BOOLEANS) if (typeof src[key] === "boolean") out[key] = src[key] as boolean;
  for (const key of Object.keys(SETTING_RANGES) as NumericKey[]) {
    const v = src[key];
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    const [lo, hi, step] = SETTING_RANGES[key];
    out[key] = roundTo(Math.min(hi, Math.max(lo, Math.round(v / step) * step)));
  }
  return out;
}
