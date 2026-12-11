// Pure helpers that change a collage's header: its layout (template), kept shape and own settings,
// keeping any fold marker and title. No DOM, no Obsidian imports.
import { collageType, formatCollageHeader, mapHeader, parseCollageHeader, splitHeader } from "./header.ts";
import { type ChoiceKey, type ChoiceValue, type OverrideKey, setCollageChoice, setCollageOverride, setHeaderAspect } from "./overrides.ts";
import { findEmbedSpans } from "./params.ts";

/** Set a collage callout's template id (null means auto), keeping any fold marker and title. */
export function setTemplateId(headerLine: string, id: string | null): string {
  const h = parseCollageHeader(headerLine);
  return h ? formatCollageHeader({ ...h, type: collageType(id) }) : headerLine;
}

/**
 * After the number of images changed, a collage whose explicit template no longer has the right
 * number of cells switches to Auto, so the editor never leaves a count mismatch behind. Unknown
 * template ids and blocks without a collage header are left alone.
 */
export function fitTemplateToCount(text: string, templateCount: (id: string) => number | undefined): string {
  const { header, rest } = splitHeader(text);
  const id = parseCollageHeader(header)?.templateId;
  if (!id) return text;
  const cells = templateCount(id);
  if (cells === undefined || cells === findEmbedSpans(text).length) return text;
  return setHeaderAspect(setTemplateId(header, null), null) + rest;
}

/** Set the template id on a collage block's header line (the first line); null means Auto. */
export function withTemplateId(text: string, id: string | null): string {
  // A layout picked by hand (or Auto) drops any shape kept from an earlier lock.
  return mapHeader(text, (header) => setHeaderAspect(setTemplateId(header, id), null));
}

/**
 * Lock an Auto collage to the layout and overall shape it is showing, so that reordering or replacing
 * images does not rearrange it. A collage that already names a template is left alone.
 */
export function pinLayout(text: string, id: string, aspect: number): string {
  const { header, rest } = splitHeader(text);
  if (parseCollageHeader(header)?.templateId !== null) return text;
  return setHeaderAspect(setTemplateId(header, id), aspect) + rest;
}

/** Set or clear (null) one of a collage's own setting overrides on its header line (the first line). */
export function withOverride(text: string, key: OverrideKey, value: number | null): string {
  return mapHeader(text, (header) => setCollageOverride(header, key, value));
}

/** Set or clear (null) one of a collage's own chosen settings (frame, frame colour, captions) on its header line. */
export function withChoice<K extends ChoiceKey>(text: string, key: K, value: ChoiceValue<K> | null): string {
  return mapHeader(text, (header) => setCollageChoice(header, key, value));
}

/**
 * Give a collage's chosen layout the overall shape `aspect` (the one that crops its images least) and
 * show it at exactly that shape: the height becomes 1, by clearing the override when the plugin default
 * is 1 and writing `pw:height=1` otherwise. An Auto collage, which fits itself, is left alone.
 */
export function fitLayoutShape(text: string, aspect: number, defaultHeight: number): string {
  const { header, rest } = splitHeader(text);
  if (!parseCollageHeader(header)?.templateId) return text;
  const height = setCollageOverride(header, "height", defaultHeight === 1 ? null : 1);
  return setHeaderAspect(height, aspect) + rest;
}

/**
 * Undo a fit: drop the collage's kept shape (`pw:aspect`) so a layout picked by hand goes back to its
 * designed shape. Height and the other settings stay. An Auto collage is left alone.
 */
export function useLayoutShape(text: string): string {
  const { header, rest } = splitHeader(text);
  if (!parseCollageHeader(header)?.templateId) return text;
  return setHeaderAspect(header, null) + rest;
}
