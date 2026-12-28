// The collage header line, `> [!collage-3b|pw:gap=4]+ Title`: the one place that recognises it and
// takes it apart. The syntax is Patchwork's public interface, so every feature reads it through here.
// Also quote markers, how far a quote block reaches and a collage's body lines.
// Pure, no DOM or Obsidian imports.

/** A quote marker at the start of a line, with the one space after it that belongs to it. */
const QUOTE_MARKER = /^\s*>\s?/;

/** True if the line starts with a quote marker (`>`), as every line of a callout does. */
export function isQuoted(line: string | undefined): boolean {
  return line !== undefined && /^\s*>/.test(line);
}

/** The line's quote marker as written (with its space), or "" when it has none. */
export function quoteMarker(line: string): string {
  return QUOTE_MARKER.exec(line)?.[0] ?? "";
}

/** The line without its quote marker. */
export function unquote(line: string): string {
  return line.replace(QUOTE_MARKER, "");
}

/** True if a line, or the part of it before a picture, holds only quote markers and spaces: one, several (a quote in a quote) or none. */
export function onlyQuoteMarkers(text: string): boolean {
  return /^[\s>]*$/.test(text);
}

/** The quote block (consecutive quoted lines, 0-based and inclusive) around line `at`, or null when it is not quoted. */
export function quoteBlockAround(lines: readonly string[], at: number): { start: number; end: number } | null {
  if (!isQuoted(lines[at])) return null;
  let start = at;
  let end = at;
  while (start > 0 && isQuoted(lines[start - 1])) start--;
  while (end + 1 < lines.length && isQuoted(lines[end + 1])) end++;
  return { start, end };
}

/**
 * A collage block's lines after its header, as `raw` (written) and `line` (without the quote marker).
 * Blank lines and collage headers left inside by joining two collages are skipped, but not such a header with
 * an embed in its title, which the collage shows (PAT-239). Null when the first line is not a collage header.
 * The one walk over a collage's body (PAT-162).
 */
export function collageBody(text: string): { raw: string; line: string }[] | null {
  const lines = text.split("\n");
  if (!isCollageHeader(lines[0])) return null;
  const out: { raw: string; line: string }[] = [];
  for (const raw of lines.slice(1)) {
    if (isCollageHeader(raw) && !hasEmbedMark(collageTitle(raw))) continue;
    const line = unquote(raw);
    if (line.trim() !== "") out.push({ raw, line });
  }
  return out;
}

/** A callout header line: quote marker and `[!`, type, optional `|metadata`, then `]`, fold marker and title. */
const CALLOUT_HEADER = /^(\s*>\s*\[!)([A-Za-z0-9_-]+)(?:\|([^\]\n]*))?(\][+-]?[^\n]*)$/;

/**
 * A collage callout type: `collage`, or `collage-<template id>`. Looser than a real id (`isTemplateId` in
 * templates.ts) on purpose: a mistyped one is still a collage, drawn with the layout Auto picks.
 */
const COLLAGE_TYPE = /^collage(?:-([a-z0-9_-]+))?$/i;

/** Parse a callout type such as "collage" or "collage-3b". Returns null if not a collage. */
export function parseCalloutType(type: string): { templateId: string | null } | null {
  const m = COLLAGE_TYPE.exec(type.trim());
  if (!m) return null;
  return { templateId: m[1] ? m[1].toLowerCase() : null };
}

export interface CollageHeader {
  /** Everything before the type, as written: the quote marker and `[!`. */
  prefix: string;
  /** The type as written, e.g. `collage-3B`. */
  type: string;
  /** Template id in lower case, or null for Auto. */
  templateId: string | null;
  /** The metadata after `|` (own settings), empty when there is none. */
  meta: string;
  /** Everything from the closing `]` on, as written: fold marker and title. */
  rest: string;
}

/** A collage header line taken apart, or null if the line is not one. */
export function parseCollageHeader(line: string): CollageHeader | null {
  const m = CALLOUT_HEADER.exec(line);
  if (!m) return null;
  const type = parseCalloutType(m[2]);
  if (!type) return null;
  return { prefix: m[1], type: m[2], templateId: type.templateId, meta: m[3] ?? "", rest: m[4] };
}

/** The callout type of a callout header line (any callout, not only collages), or null if it is not one. */
export function calloutTypeOf(line: string): string | null {
  return CALLOUT_HEADER.exec(line)?.[2] ?? null;
}

/** The title written on a collage header line, or "" when it has none or the line is not one. */
export function collageTitle(line: string): string {
  return parseCollageHeader(line)?.rest.replace(/^\][+-]?/, "").trim() ?? "";
}

/**
 * Whether lines of a collage hold nothing anyone wrote: no title, on its header or on one left inside by joining,
 * and no other text or picture. Only then may an edit that takes the collage's pictures take the callout too.
 */
export function isEmptyCollage(lines: readonly string[]): boolean {
  return lines.every((line) => !(isCollageHeader(line) ? collageTitle(line) : unquote(line).trim()));
}

/** True if text has the start of an embed, of anything: a picture, a video, a note, a web address. */
export function hasEmbedMark(text: string): boolean {
  return text.includes("![");
}

/** True if the line is a collage header. */
export function isCollageHeader(line: string): boolean {
  return parseCollageHeader(line) !== null;
}

/** A header line put back together. The type is written as given, so an unchanged header keeps its case. */
export function formatCollageHeader(h: CollageHeader): string {
  return `${h.prefix}${h.type}${h.meta ? "|" + h.meta : ""}${h.rest}`;
}

/** The callout type for a template id (null means Auto). */
export function collageType(templateId: string | null): string {
  return templateId ? `collage-${templateId}` : "collage";
}

/** A new header line for a collage with the given template (null means Auto) and metadata. */
export function collageHeaderLine(templateId: string | null, meta = ""): string {
  return formatCollageHeader({ prefix: "> [!", type: collageType(templateId), templateId, meta, rest: "]" });
}

/**
 * True if text starts with a collage header whose quote marker is already gone: how Obsidian renders
 * a header left inside another collage (two collages joined by deleting the blank line between them).
 */
export function startsWithCollageHeader(text: string): boolean {
  return isCollageHeader("> " + text.trimStart().split("\n")[0]);
}

/** A block's first line (its header) and the rest, which keeps its leading newline ("" if none). */
export function splitHeader(text: string): { header: string; rest: string } {
  const nl = text.indexOf("\n");
  return nl === -1 ? { header: text, rest: "" } : { header: text.slice(0, nl), rest: text.slice(nl) };
}

/** Rewrite a block's first line (its header) and keep the rest. */
export function mapHeader(text: string, fn: (header: string) => string): string {
  const { header, rest } = splitHeader(text);
  return fn(header) + rest;
}
