// The collage header line, `> [!collage-3b|pw:gap=4]+ Title`: the one place that recognises it and
// takes it apart. The syntax is Patchwork's public interface, so every feature reads it through here.
// Pure, no DOM or Obsidian imports.

/** A callout header line: quote marker and `[!`, type, optional `|metadata`, then `]`, fold marker and title. */
const CALLOUT_HEADER = /^(\s*>\s*\[!)([A-Za-z0-9_-]+)(?:\|([^\]\n]*))?(\][+-]?[^\n]*)$/;

/** A collage callout type: `collage`, or `collage-<template id>`. */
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
