// Pure: which pictures form an auto-gallery: the runs in a note's lines, for Live Preview and every edit, and
// in the pictures of a paragraph Reading view has drawn, which must come out the same. How a gallery is laid
// out is in `galleryPlan.ts`. No DOM, no Obsidian imports.
import { type ImageEmbed, parseImageLine } from "./embed.ts";
import { isParagraphLine, type LineKind, lineKinds } from "./noteStructure.ts";
import { standsAlone } from "./params.ts";

export interface ImageRun {
  /** Zero-based index of the first and last line of the run. */
  startLine: number;
  endLine: number;
  embeds: readonly ImageEmbed[];
}

/**
 * Find auto-gallery runs. A paragraph (consecutive non-blank lines) qualifies only if every
 * line in it is an image embed; any other text in the paragraph disqualifies all of it.
 * Within a qualifying paragraph, 2+ embeds form a run. Embeds sharing a line join it when sameLine;
 * without it, such a line stays as Obsidian draws it and splits the run, as pw:solo, pw:float and
 * pw:center embeds do. Only lines of a paragraph count (`isParagraphLine`): never properties, fenced or
 * indented code, or a line indented under a list item.
 * If `stacked` is given, it receives the zero-based index of every image line that is not in a run
 * and directly follows another such line, in a paragraph where a run forms, so the editor can space
 * plain stacked images beside a gallery. A paragraph with no gallery keeps Obsidian's own spacing, as
 * Reading view leaves it.
 * `kinds` is what the same lines are, when already worked out: only `NoteIndex` gives it, everything else that
 * has the note read asks the index for its galleries.
 */
export function findImageRuns(lines: readonly string[], sameLine = false, stacked?: number[], kinds: readonly LineKind[] = lineKinds(lines)): ImageRun[] {
  const runs: ImageRun[] = [];
  let para: { line: number; embeds: ImageEmbed[] | null }[] = [];

  const flush = () => {
    const p = para;
    para = [];
    if (p.length === 0 || p.some((l) => l.embeds === null)) return;
    let cur: (ImageRun & { embeds: ImageEmbed[] }) | null = null;
    const first = runs.length;
    const close = () => { if (cur && cur.embeds.length >= 2) runs.push(cur); cur = null; };
    for (const { line, embeds } of p) {
      if ((!sameLine && embeds!.length > 1) || embeds!.some((e) => standsAlone(e.params))) { close(); continue; }
      if (cur) { cur.endLine = line; cur.embeds.push(...embeds!); }
      else cur = { startLine: line, endLine: line, embeds: [...embeds!] };
    }
    close();
    if (stacked && runs.length > first) {
      const inRun = (line: number) => runs.slice(first).some((r) => line >= r.startLine && line <= r.endLine);
      for (let k = 1; k < p.length; k++) {
        if (!inRun(p[k].line) && !inRun(p[k - 1].line)) stacked.push(p[k].line);
      }
    }
  };

  kinds.forEach((kind, i) => {
    if (isParagraphLine(kind)) para.push({ line: i, embeds: parseImageLine(lines[i], true) });
    // Unindented lines below it go on with the item's paragraph, which its own content keeps from being a gallery.
    else if (kind === "under") para.push({ line: i, embeds: null });
    else flush();
  });
  flush();
  return runs;
}

/**
 * Group consecutive non-solo items into runs of two or more. A solo item is never in a run and
 * ends the one before it. Returns [start, end] index pairs (inclusive).
 */
export function groupRuns(solo: boolean[]): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  const close = (end: number) => { if (start >= 0 && end - start >= 1) runs.push([start, end]); start = -1; };
  solo.forEach((isSolo, i) => {
    if (isSolo) { close(i - 1); return; }
    if (start < 0) start = i;
  });
  close(solo.length - 1);
  return runs;
}

/** A piece of a Reading view paragraph of pictures: a gallery, or pictures left as they are. */
export type ParagraphPiece =
  | { kind: "gallery"; items: number[] }
  /** `stacked`: the items after the first, which keep their own line but get a gallery's spacing. */
  | { kind: "plain"; items: number[]; stacked: number[] };

/**
 * For each picture of a Reading view paragraph (`lineOf[i]`: how many line breaks come before it),
 * whether it shares its line with another picture while same-line galleries are off. Such pictures
 * stay as Obsidian draws them and split the gallery around them, as in Live Preview. Under strict
 * line breaks the page cannot tell lines from spaces, so none is marked.
 */
export function sharesLine(lineOf: number[], sameLine: boolean, strictLineBreaks: boolean): boolean[] {
  if (sameLine || strictLineBreaks) return lineOf.map(() => false);
  return lineOf.map((line) => lineOf.filter((l) => l === line).length > 1);
}

/**
 * Split a Reading view paragraph of pictures (in note order; `solo[i]` when picture i stands alone:
 * pinned, floated or centred) into pieces, in order: each run of two or more becomes a gallery, and
 * the pictures between runs stay together as plain pictures. Every picture is in exactly one piece.
 * Null when no gallery forms, so the paragraph is left as Obsidian drew it.
 */
export function planParagraph(solo: boolean[]): ParagraphPiece[] | null {
  const runs = groupRuns(solo);
  if (runs.length === 0) return null;
  const pieces: ParagraphPiece[] = [];
  let plain: Extract<ParagraphPiece, { kind: "plain" }> | null = null;
  for (let i = 0; i < solo.length;) {
    const run = runs.find(([start]) => start === i);
    if (run) {
      pieces.push({ kind: "gallery", items: Array.from({ length: run[1] - run[0] + 1 }, (_, k) => run[0] + k) });
      plain = null;
      i = run[1] + 1;
    } else {
      if (!plain) { plain = { kind: "plain", items: [], stacked: [] }; pieces.push(plain); }
      if (plain.items.length) plain.stacked.push(i);
      plain.items.push(i);
      i++;
    }
  }
  return pieces;
}
