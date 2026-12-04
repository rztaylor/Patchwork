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

/**
 * Where the block that was at `pos` in `before` is in `after`. `mapped` is the editor's own mapping of
 * `pos`, which can land on another block when a change arrives as a text diff (the file was edited
 * elsewhere): if a different block with the original images exists, that one is ours. When the block's
 * own images changed there is no such match and `mapped` stands.
 */
export function followBlock(before: string, pos: number, after: string, mapped: number, sameLine = false): number {
  const blockAt = (lines: string[], line: number) => {
    const r = readBlockLines(lines, line, sameLine);
    if (!r) return null;
    const own = lines.slice(r.startLine, r.endLine + 1);
    // A collage's header holds its settings, which we rewrite: it is identified by what follows.
    return { start: r.startLine, whole: own.join("\n"), body: (r.kind === "collage" ? own.slice(1) : own).join("\n") };
  };
  const lineOf = (text: string, at: number) => text.slice(0, at).split("\n").length - 1;
  const was = blockAt(before.split("\n"), lineOf(before, pos));
  if (!was || !was.body) return mapped;
  const lines = after.split("\n");
  const near = lineOf(after, mapped);
  if (blockAt(lines, near)?.body === was.body) return mapped;
  const found = new Map<number, string>();
  for (let i = 0; i < lines.length; i++) {
    const b = blockAt(lines, i);
    if (b?.body === was.body) found.set(b.start, b.whole);
  }
  const exact = [...found].filter(([, whole]) => whole === was.whole);
  const starts = (exact.length ? exact : [...found]).map(([start]) => start);
  if (!starts.length) return mapped;
  const best = starts.reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a));
  return lines.slice(0, best).reduce((n, l) => n + l.length + 1, 0);
}
