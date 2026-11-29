// Pure: work out which collage or gallery a line of the note belongs to. No DOM, no Obsidian imports.
import { locateQuoteBlock } from "./edit.ts";
import { findImageRuns, parseCalloutType } from "./params.ts";

export interface BlockLines {
  kind: "collage" | "gallery";
  /** Zero-based first and last line of the block (inclusive). */
  startLine: number;
  endLine: number;
  /** Collage template id, or null for auto (always null for a gallery). */
  templateId: string | null;
}

const HEADER = /^\s*>\s*\[!([A-Za-z0-9_-]+)(?:\|[^\]]*)?\]/;

/**
 * The block containing `lineIndex`: a collage callout (the line is in its quote block, whose first
 * line is a collage header) or an auto-gallery run. Null if the line is in neither.
 */
export function readBlockLines(lines: string[], lineIndex: number, sameLine = false): BlockLines | null {
  if (lineIndex < 0 || lineIndex >= lines.length) return null;
  if (/^\s*>/.test(lines[lineIndex])) {
    let start = lineIndex;
    while (start > 0 && /^\s*>/.test(lines[start - 1])) start--;
    const header = HEADER.exec(lines[start]);
    const type = header ? parseCalloutType(header[1]) : null;
    const block = locateQuoteBlock(lines, start);
    if (type && block) return { kind: "collage", startLine: block.start, endLine: block.end, templateId: type.templateId };
    return null;
  }
  const run = findImageRuns(lines, sameLine).find((r) => r.startLine <= lineIndex && lineIndex <= r.endLine);
  return run ? { kind: "gallery", startLine: run.startLine, endLine: run.endLine, templateId: null } : null;
}
