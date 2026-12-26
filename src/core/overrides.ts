// Per-collage setting overrides, stored in the callout header's metadata (the part after a pipe):
//   > [!collage-3d|pw:gap=2 pw:radius=12 pw:height=1.2 pw:frame=thick pw:frame-color=white]
// Obsidian keeps and ignores unknown metadata, so without the plugin the callout still shows normally.
// Galleries have no header, so they only use the plugin-wide settings. Pure; no DOM, no Obsidian.
import { formatCollageHeader, parseCollageHeader, type CollageHeader } from "./header.ts";
import { clampToStep, COLLAGE_CAPTIONS, FRAME_COLORS, FRAME_STYLES, pickChoice, SETTING_RANGES, type CollageCaptions, type FrameColor, type FrameStyle } from "./settings.ts";

export interface CollageOverrides {
  gap?: number;
  radius?: number;
  /** Height multiplier (1 keeps the collage's shape); undefined follows the default. */
  height?: number;
  /** Frame style and colour; undefined follows the default. */
  frame?: FrameStyle;
  frameColor?: FrameColor;
  /** Where this collage's captions show; undefined follows the default (PAT-75 spike). */
  captions?: CollageCaptions;
  /** Overall shape (width / height) kept from Auto when the editor locks a layout. Not a user setting. */
  aspect?: number;
}

/** The numeric overrides, edited with sliders. */
export type OverrideKey = "gap" | "radius" | "height";
/** The overrides chosen from a list, edited with buttons. */
export type ChoiceKey = "frame" | "frameColor" | "captions";
export type ChoiceValue<K extends ChoiceKey> = NonNullable<CollageOverrides[K]>;

const CHOICES: { [K in ChoiceKey]: readonly ChoiceValue<K>[] } = { frame: FRAME_STYLES, frameColor: FRAME_COLORS, captions: COLLAGE_CAPTIONS };
/** How each setting is named in the header, after `pw:`. */
const TOKEN_NAME: Record<keyof CollageOverrides, string> = {
  gap: "gap", radius: "radius", height: "height", frame: "frame", frameColor: "frame-color", captions: "captions", aspect: "aspect",
};
/** The names "Reset to plugin defaults" removes: every setting but the kept shape, which belongs to the layout. */
const SETTING_NAMES: readonly string[] = Object.values(TOKEN_NAME).filter((name) => name !== TOKEN_NAME.aspect);
/** Settings of earlier versions, no longer read. They count as Patchwork's own only with the `pw:` prefix. */
const RETIRED_NAMES: readonly string[] = ["fit", "nofit"];

const isChoice = (key: ChoiceKey, v: unknown): boolean => pickChoice(CHOICES[key] as readonly string[], v) !== undefined;

const GAP = SETTING_RANGES.collageGap;
const RADIUS = SETTING_RANGES.collageRadius;
const HEIGHT = SETTING_RANGES.collageHeight;
const rangeFor = (key: OverrideKey) => (key === "gap" ? GAP : key === "radius" ? RADIUS : HEIGHT);

/** One word of the metadata: an optional `pw:`, a name, and an optional `=value`. Reading and rewriting share it. */
const TOKEN = /^(pw:)?([a-z]+(?:-[a-z]+)*)(?:=(.*))?$/i;
/** What separates the words: spaces and commas. */
const SEPARATORS = /[\s,]+/;

/** Parse the metadata string (tokens separated by spaces or commas). Bad tokens are ignored. */
export function parseCollageMetadata(meta: string): CollageOverrides {
  const out: CollageOverrides = {};
  for (const raw of meta.split(SEPARATORS)) {
    const m = TOKEN.exec(raw);
    if (!m) continue;
    const key = m[2].toLowerCase();
    const val = m[3];
    // (An older "pw:fit" / "pw:nofit" is ignored.)
    if ((key === "gap" || key === "radius" || key === "height") && val !== undefined && val !== "" && Number.isFinite(Number(val))) {
      out[key] = clampToStep(Number(val), rangeFor(key));
    }
    for (const c of ["frame", "frameColor", "captions"] as const) {
      if (key === TOKEN_NAME[c] && isChoice(c, val)) (out as Record<ChoiceKey, string>)[c] = val.toLowerCase();
    }
    if (key === "aspect" && Number(val) > 0 && Number.isFinite(Number(val))) out.aspect = Number(val);
  }
  return out;
}

/** The kept shape as it is written, to three decimal places. */
const roundAspect = (aspect: number): number => Math.round(aspect * 1000) / 1000;

/** One setting as the word that writes it in the header. */
const settingToken = (key: keyof CollageOverrides, value: string | number): string => `pw:${TOKEN_NAME[key]}=${value}`;

/**
 * A set of overrides in one canonical form, for telling whether two sets are the same (empty when
 * there are none). It is never written to a note: a header is changed one word at a time, below.
 */
export function formatCollageMetadata(o: CollageOverrides): string {
  const shown: CollageOverrides = o.aspect === undefined ? o : { ...o, aspect: roundAspect(o.aspect) };
  return (Object.keys(TOKEN_NAME) as (keyof CollageOverrides)[])
    .flatMap((key) => { const value = shown[key]; return value === undefined ? [] : [settingToken(key, value)]; })
    .join(" ");
}

/** The overrides written in a collage's header line. */
export function headerOverrides(headerLine: string): CollageOverrides {
  const h = parseCollageHeader(headerLine);
  return h && h.meta ? parseCollageMetadata(h.meta) : {};
}

/**
 * The header name of the setting a word writes (`pw:gap=4`, or `gap=4` as older notes have it), whatever
 * its value; null for any other word. A name without a value is not a setting, so a word such as `gap`
 * that a CSS snippet keys on is never taken for one.
 */
function settingName(token: string): string | null {
  const m = TOKEN.exec(token);
  return m && m[3] !== undefined ? m[2].toLowerCase() : null;
}

/**
 * True for a word "Reset to plugin defaults" removes: a setting with its value, or a word an earlier
 * version left (`pw:fit`, `pw:fit=false`), which needs its `pw:` because `fit` alone may be the user's.
 */
function isResettable(token: string): boolean {
  const m = TOKEN.exec(token);
  const isSetting = !!m && m[3] !== undefined && SETTING_NAMES.includes(m[2].toLowerCase());
  const isRetired = !!m && m[1] !== undefined && RETIRED_NAMES.includes(m[2].toLowerCase());
  return isSetting || isRetired;
}

/**
 * The metadata with each word replaced by what `fn` returns for it, or removed (null) along with one
 * separator next to it. Every other word and separator stays exactly as written, so words the plugin
 * does not know (a CSS snippet's, a newer version's) are never touched.
 */
function mapTokens(meta: string, fn: (token: string) => string | null): string {
  // Even places hold words, odd places the separators between them.
  const parts = meta.split(new RegExp(`(${SEPARATORS.source})`));
  let out = "";
  let firstRemoved = false;
  for (let i = 0; i < parts.length; i += 2) {
    const token = parts[i] === "" ? "" : fn(parts[i]);
    if (token === null) firstRemoved ||= i === 0;
    // The separator before a removed word goes with it; the first word has none, so the one after it goes.
    else out += (i === 0 || (firstRemoved && out === "") ? "" : parts[i - 1]) + token;
  }
  return out;
}

/**
 * The metadata with the setting `name` written as `token`, or removed (null). The word goes where the
 * setting was first written, or at the end when it was not there; any repeat of it is removed, because
 * the last one written is the one read.
 */
function withToken(meta: string, name: string, token: string | null): string {
  let placed = token === null;
  const out = mapTokens(meta, (word) => {
    if (settingName(word) !== name) return word;
    if (placed) return null;
    placed = true;
    return token;
  });
  if (placed) return out;
  return out + (/[^\s,]$/.test(out) ? " " : "") + token;
}

/** The header line with its metadata replaced, keeping the template id, fold marker and title. */
function withMetadata(h: CollageHeader, meta: string): string {
  // Separators alone say nothing, so they do not keep the bar.
  return formatCollageHeader({ ...h, meta: /[^\s,]/.test(meta) ? meta : "" });
}

/** The header line with one setting written as `value`, or removed (null). Not a collage header: unchanged. */
function withSetting(headerLine: string, key: keyof CollageOverrides, value: string | number | null): string {
  const h = parseCollageHeader(headerLine);
  if (!h) return headerLine;
  return withMetadata(h, withToken(h.meta, TOKEN_NAME[key], value === null ? null : settingToken(key, value)));
}

/**
 * Set or clear (null) one override in a collage header line, keeping the template id, fold marker,
 * title and every other word of the metadata. A header that is not a collage header is returned unchanged.
 */
export function setCollageOverride(headerLine: string, key: OverrideKey, value: number | null): string {
  return withSetting(headerLine, key, value === null ? null : clampToStep(Number(value), rangeFor(key)));
}

/**
 * Set or clear (null) one chosen override (frame, frame colour or captions) in a collage header line. A
 * value outside its list, or a header that is not a collage header, leaves the line unchanged.
 */
export function setCollageChoice<K extends ChoiceKey>(headerLine: string, key: K, value: ChoiceValue<K> | null): string {
  if (value !== null && !isChoice(key, value)) return headerLine;
  return withSetting(headerLine, key, value);
}

/** Set or clear (null) the kept overall shape in a collage header line. */
export function setHeaderAspect(headerLine: string, aspect: number | null): string {
  return withSetting(headerLine, "aspect", aspect === null ? null : roundAspect(aspect));
}

/**
 * Remove every setting override from a collage header line, so it follows the plugin defaults again.
 * Words that are not Patchwork's settings stay, and so does the kept shape.
 */
export function clearCollageOverrides(headerLine: string): string {
  const h = parseCollageHeader(headerLine);
  if (!h) return headerLine;
  return withMetadata(h, mapTokens(h.meta, (word) => (isResettable(word) ? null : word)));
}
