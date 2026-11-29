// Per-collage setting overrides, stored in the callout header's metadata (the part after a pipe):
//   > [!collage-3d|pw:gap=2 pw:radius=12 pw:fit]
// Obsidian keeps and ignores unknown metadata, so without the plugin the callout still shows normally.
// Galleries have no header, so they only use the plugin-wide settings. Pure; no DOM, no Obsidian.
import { SETTING_RANGES } from "./settings.ts";

export interface CollageOverrides {
  gap?: number;
  radius?: number;
  /** true: fit the shape to the pictures; false: keep the designed shape; undefined: follow the default. */
  fit?: boolean;
}

export type OverrideKey = keyof CollageOverrides;

const clampTo = (v: number, [lo, hi, step]: readonly [number, number, number]) =>
  Math.min(hi, Math.max(lo, Math.round(v / step) * step));

const GAP = SETTING_RANGES.collageGap;
const RADIUS = SETTING_RANGES.collageRadius;

/** Parse the metadata string (tokens separated by spaces or commas). Bad tokens are ignored. */
export function parseCollageMetadata(meta: string): CollageOverrides {
  const out: CollageOverrides = {};
  for (const raw of meta.split(/[\s,]+/)) {
    const m = /^(?:pw:)?([a-z]+)(?:=(.*))?$/i.exec(raw.trim());
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2];
    if ((key === "gap" || key === "radius") && val !== undefined && val !== "" && Number.isFinite(Number(val))) {
      out[key] = clampTo(Number(val), key === "gap" ? GAP : RADIUS);
    } else if (key === "fit") {
      out.fit = val === undefined ? true : !/^(false|no|off|0)$/i.test(val);
    } else if (key === "nofit") {
      out.fit = false;
    }
  }
  return out;
}

/** The metadata string for a set of overrides (empty when there are none). */
export function formatCollageMetadata(o: CollageOverrides): string {
  const parts: string[] = [];
  if (o.gap !== undefined) parts.push(`pw:gap=${o.gap}`);
  if (o.radius !== undefined) parts.push(`pw:radius=${o.radius}`);
  if (o.fit !== undefined) parts.push(o.fit ? "pw:fit" : "pw:nofit");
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
export function setCollageOverride(headerLine: string, key: OverrideKey, value: number | boolean | null): string {
  const m = HEADER_SPLIT.exec(headerLine);
  if (!m) return headerLine;
  const o = headerOverrides(headerLine);
  if (value === null) delete o[key];
  else if (key === "fit") o.fit = Boolean(value);
  else o[key] = clampTo(Number(value), key === "gap" ? GAP : RADIUS);
  const meta = formatCollageMetadata(o);
  return `${m[1]}${meta ? "|" + meta : ""}${m[2]}`;
}

/** Remove every override from a collage header line, so the collage follows the plugin defaults again. */
export function clearCollageOverrides(headerLine: string): string {
  const m = HEADER_SPLIT.exec(headerLine);
  return m ? `${m[1]}${m[2]}` : headerLine;
}

export interface CollageStyle { gap: number; radius: number; fit: boolean }

/** The values a collage actually uses: its own overrides, then the plugin defaults. */
export function effectiveCollage(defaults: CollageStyle, o: CollageOverrides): CollageStyle {
  return { gap: o.gap ?? defaults.gap, radius: o.radius ?? defaults.radius, fit: o.fit ?? defaults.fit };
}
