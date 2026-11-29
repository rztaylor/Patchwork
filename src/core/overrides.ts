// Per-collage setting overrides, stored in the callout header's metadata (the part after a pipe):
//   > [!collage-3d|pw:gap=2 pw:radius=12 pw:height=1.2]
// Obsidian keeps and ignores unknown metadata, so without the plugin the callout still shows normally.
// Galleries have no header, so they only use the plugin-wide settings. Pure; no DOM, no Obsidian.
import { roundTo, SETTING_RANGES } from "./settings.ts";

export interface CollageOverrides {
  gap?: number;
  radius?: number;
  /** Height multiplier (1 keeps the collage's shape); undefined follows the default. */
  height?: number;
}

export type OverrideKey = keyof CollageOverrides;

const clampTo = (v: number, [lo, hi, step]: readonly [number, number, number]) =>
  roundTo(Math.min(hi, Math.max(lo, Math.round(v / step) * step)));

const GAP = SETTING_RANGES.collageGap;
const RADIUS = SETTING_RANGES.collageRadius;
const HEIGHT = SETTING_RANGES.collageHeight;
const rangeFor = (key: OverrideKey) => (key === "gap" ? GAP : key === "radius" ? RADIUS : HEIGHT);

/** Parse the metadata string (tokens separated by spaces or commas). Bad tokens are ignored. */
export function parseCollageMetadata(meta: string): CollageOverrides {
  const out: CollageOverrides = {};
  for (const raw of meta.split(/[\s,]+/)) {
    const m = /^(?:pw:)?([a-z]+)(?:=(.*))?$/i.exec(raw.trim());
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2];
    // (An older "pw:fit" / "pw:nofit" is ignored.)
    if ((key === "gap" || key === "radius" || key === "height") && val !== undefined && val !== "" && Number.isFinite(Number(val))) {
      out[key] = clampTo(Number(val), rangeFor(key));
    }
  }
  return out;
}

/** The metadata string for a set of overrides (empty when there are none). */
export function formatCollageMetadata(o: CollageOverrides): string {
  const parts: string[] = [];
  if (o.gap !== undefined) parts.push(`pw:gap=${o.gap}`);
  if (o.radius !== undefined) parts.push(`pw:radius=${o.radius}`);
  if (o.height !== undefined) parts.push(`pw:height=${o.height}`);
  return parts.join(" ");
}

const HEADER_META = /\[!collage(?:-[a-z0-9_-]+)?(?:\|([^\]]*))?\]/i;
const HEADER_SPLIT = /^(\s*>\s*\[!collage(?:-[a-z0-9_-]+)?)(?:\|[^\]]*)?(\].*)$/i;

/** The overrides written in a collage's header line. */
export function headerOverrides(headerLine: string): CollageOverrides {
  const m = HEADER_META.exec(headerLine);
  return m && m[1] ? parseCollageMetadata(m[1]) : {};
}

/**
 * Set or clear (null) one override in a collage header line, keeping the template id, fold marker and
 * title. A header that is not a collage header is returned unchanged.
 */
export function setCollageOverride(headerLine: string, key: OverrideKey, value: number | null): string {
  const m = HEADER_SPLIT.exec(headerLine);
  if (!m) return headerLine;
  const o = headerOverrides(headerLine);
  if (value === null) delete o[key];
  else o[key] = clampTo(Number(value), rangeFor(key));
  const meta = formatCollageMetadata(o);
  return `${m[1]}${meta ? "|" + meta : ""}${m[2]}`;
}

/** Remove every override from a collage header line, so the collage follows the plugin defaults again. */
export function clearCollageOverrides(headerLine: string): string {
  const m = HEADER_SPLIT.exec(headerLine);
  return m ? `${m[1]}${m[2]}` : headerLine;
}

export interface CollageStyle { gap: number; radius: number; height: number }

/** The values a collage actually uses: its own overrides, then the plugin defaults. */
export function effectiveCollage(defaults: CollageStyle, o: CollageOverrides): CollageStyle {
  return { gap: o.gap ?? defaults.gap, radius: o.radius ?? defaults.radius, height: o.height ?? defaults.height };
}
