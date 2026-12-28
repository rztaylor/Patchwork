// Per-collage setting overrides, stored in the callout header's metadata (the part after a pipe):
//   > [!collage-3d|pw:gap=2 pw:radius=12 pw:height=1.2 pw:frame=thick pw:frame-color=white]
// Obsidian keeps and ignores unknown metadata, so without the plugin the callout still shows normally.
// Galleries have no header: a note's own settings for them are in noteSettings.ts. Adding a setting takes its
// type, a row in `SPECS`, a sample value in test/setting-tables.test.ts, and a field in the settings popover
// (`COLLAGE_FIELDS` in ui/popoverTarget.ts). Nothing checks for the field: without it the setting works when
// written by hand but has no control. Pure; no DOM, no Obsidian.
import { formatCollageHeader, parseCollageHeader, type CollageHeader } from "./header.ts";
import { clampToStep, COLLAGE_CAPTIONS, FRAME_COLORS, FRAME_STYLES, pickChoice, SETTING_RANGES, type CollageCaptions, type FrameColor, type FrameStyle, type SettingRange } from "./settings.ts";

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

type Spec<T> = { name: string } & (
  | { kind: "number"; range: SettingRange }
  | { kind: "choice"; choices: readonly T[] }
  | { kind: "shape" }
);

/**
 * Every setting a header can hold, once: the name that writes it (after `pw:`) and what it may be.
 * Reading, writing, the canonical form and Reset all come from this table, in this order.
 */
const SPECS = {
  gap: { name: "gap", kind: "number", range: SETTING_RANGES.collageGap },
  radius: { name: "radius", kind: "number", range: SETTING_RANGES.collageRadius },
  height: { name: "height", kind: "number", range: SETTING_RANGES.collageHeight },
  frame: { name: "frame", kind: "choice", choices: FRAME_STYLES },
  frameColor: { name: "frame-color", kind: "choice", choices: FRAME_COLORS },
  captions: { name: "captions", kind: "choice", choices: COLLAGE_CAPTIONS },
  // Belongs to the layout, not to the settings: "Reset to plugin defaults" keeps it.
  aspect: { name: "aspect", kind: "shape" },
} as const satisfies { [K in keyof CollageOverrides]-?: Spec<NonNullable<CollageOverrides[K]>> };

type Key = keyof CollageOverrides;
type KeyOfKind<Kind extends string> = { [K in Key]: (typeof SPECS)[K] extends { kind: Kind } ? K : never }[Key];

/** The numeric overrides, edited with sliders. */
export type OverrideKey = KeyOfKind<"number">;
/** The overrides chosen from a list, edited with buttons. */
export type ChoiceKey = KeyOfKind<"choice">;
export type ChoiceValue<K extends ChoiceKey> = NonNullable<CollageOverrides[K]>;

const KEYS = Object.keys(SPECS) as Key[];
/** Whether a setting is a numeric one, written with `setCollageOverride`; one chosen from a list goes through `setCollageChoice`. */
export const isOverrideKey = (key: Key): key is OverrideKey => SPECS[key].kind === "number";
/** The numeric overrides, in the table's order. */
export const OVERRIDE_KEYS: readonly OverrideKey[] = KEYS.filter(isOverrideKey);
const KEY_OF_NAME = new Map<string, Key>(KEYS.map((key) => [SPECS[key].name, key]));
/** The names "Reset to plugin defaults" removes. */
const SETTING_NAMES: readonly string[] = KEYS.filter((key) => SPECS[key].kind !== "shape").map((key) => SPECS[key].name);
/** Settings of earlier versions, no longer read. They count as Patchwork's own only with the `pw:` prefix. */
const RETIRED_NAMES: readonly string[] = ["fit", "nofit"];

const isChoice = (key: ChoiceKey, v: unknown): boolean => pickChoice(SPECS[key].choices as readonly string[], v) !== undefined;

/** What a word's value sets its setting to, or undefined when the setting cannot hold it. */
function readValue(spec: (typeof SPECS)[Key], val: string | undefined): string | number | undefined {
  const n = Number(val);
  switch (spec.kind) {
    case "number": return val !== undefined && val !== "" && Number.isFinite(n) ? clampToStep(n, spec.range) : undefined;
    case "choice": return pickChoice(spec.choices as readonly string[], val);
    case "shape": return n > 0 && Number.isFinite(n) ? n : undefined;
  }
}

/** One word of the metadata: an optional `pw:`, a name, and an optional `=value`. Reading and rewriting share it. */
const TOKEN = /^(pw:)?([a-z]+(?:-[a-z]+)*)(?:=(.*))?$/i;
/** What separates the words: spaces and commas. */
const SEPARATORS = /[\s,]+/;

/** Parse the metadata string (tokens separated by spaces or commas). Bad tokens are ignored. */
export function parseCollageMetadata(meta: string): CollageOverrides {
  const out: Partial<Record<Key, string | number>> = {};
  for (const raw of meta.split(SEPARATORS)) {
    const m = TOKEN.exec(raw);
    // (A word that is not a setting, such as an older "pw:fit", is ignored.)
    const key = m && KEY_OF_NAME.get(m[2].toLowerCase());
    if (!key) continue;
    const value = readValue(SPECS[key], m[3]);
    if (value !== undefined) out[key] = value;
  }
  return out as CollageOverrides;
}

/** The kept shape as it is written, to three decimal places. */
const roundAspect = (aspect: number): number => Math.round(aspect * 1000) / 1000;

/** One setting as the word that writes it in the header. */
const settingToken = (key: Key, value: string | number): string => `pw:${SPECS[key].name}=${value}`;

/**
 * A set of overrides in one canonical form, for telling whether two sets are the same (empty when
 * there are none). It is never written to a note: a header is changed one word at a time, below.
 */
export function formatCollageMetadata(o: CollageOverrides): string {
  const shown: CollageOverrides = o.aspect === undefined ? o : { ...o, aspect: roundAspect(o.aspect) };
  return KEYS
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
function withSetting(headerLine: string, key: Key, value: string | number | null): string {
  const h = parseCollageHeader(headerLine);
  if (!h) return headerLine;
  return withMetadata(h, withToken(h.meta, SPECS[key].name, value === null ? null : settingToken(key, value)));
}

/**
 * Set or clear (null) one override in a collage header line, keeping the template id, fold marker,
 * title and every other word of the metadata. A header that is not a collage header is returned unchanged.
 */
export function setCollageOverride(headerLine: string, key: OverrideKey, value: number | null): string {
  return withSetting(headerLine, key, value === null ? null : clampToStep(Number(value), SPECS[key].range));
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
