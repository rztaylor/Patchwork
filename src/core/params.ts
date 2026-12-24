// Pure parsing of embed lines and per-image parameters. No DOM, no Obsidian imports.
import { FLOAT_WIDTH_RANGE, floatParts, floatWidthOf, readSegment } from "./embedSegments.ts";
import { editorBodyStart } from "./frontmatter.ts";

export interface EmbedParams {
  caption?: string;
  /** Focal point in percent (0-100). */
  focus?: { x: number; y: number };
  /** Forced cell shape for auto-gallery rows (`pw:crop=16:9`), as written. */
  crop?: CropRatio;
  solo: boolean;
  /** Obsidian's own width parameter; ignored inside galleries and on floated pictures. */
  width?: number;
  /** Float this single picture to one side so the text beside it wraps (`pw:float`). */
  float?: "left" | "right";
  /** Width of a floated picture, percent of the column, already clamped to 20-60 (`pw:float=right,30`). */
  floatWidth?: number;
  /** Centre this single picture in the column (`pw:center`). Ignored on a picture that floats. */
  center?: true;
  /**
   * Show this single picture's caption in the note as well as the lightbox (`pw:captions`), styled as the
   * note's gallery captions. Ignored on pictures in a gallery or collage, whose block decides.
   */
  captions?: true;
}

/** A picture that never joins an auto-gallery: marked solo, floated or centred. */
export function standsAlone(p: EmbedParams): boolean {
  return p.solo || p.float !== undefined || p.center === true;
}

export interface ImageEmbed {
  kind: "wiki" | "markdown";
  /** Link target as written, without parameters (e.g. "a.jpg" or "folder/a.jpg"). */
  target: string;
  params: EmbedParams;
}

export interface CropRatio { w: number; h: number }

/** The shapes the editor offers for a gallery image, in menu order. Any other ratio can be written by hand. */
export const CROP_PRESETS: { value: string; label: string; group: "Landscape" | "Portrait" | null }[] = [
  { value: "1:1", label: "Square 1:1", group: null },
  { value: "4:3", label: "4:3", group: "Landscape" },
  { value: "3:2", label: "3:2", group: "Landscape" },
  { value: "16:9", label: "16:9", group: "Landscape" },
  { value: "3:4", label: "3:4", group: "Portrait" },
  { value: "2:3", label: "2:3", group: "Portrait" },
];

/** Width over height of a crop, or undefined when the image keeps its own shape. */
export function cropAspect(c: CropRatio | undefined): number | undefined {
  return c ? c.w / c.h : undefined;
}

/** The crop as the parameter value (`16:9`). */
export function formatCrop(c: CropRatio): string {
  return `${c.w}:${c.h}`;
}

/**
 * Which shape the editor shows as chosen: "" for none, the preset with the same ratio (so `32:18`
 * shows as 16:9), or the ratio as written, marked custom, when no preset matches.
 */
export function cropChoice(c: CropRatio | undefined): { value: string; custom: boolean } {
  if (!c) return { value: "", custom: false };
  const a = c.w / c.h;
  const preset = CROP_PRESETS.find((p) => {
    const [w, h] = p.value.split(":").map(Number);
    return Math.abs(w / h - a) < 1e-9;
  });
  return preset ? { value: preset.value, custom: false } : { value: formatCrop(c), custom: true };
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif|heic|heif|tiff?)$/i;

export function isImageTarget(target: string): boolean {
  // Ignore any "#heading" or "^block" suffix and URL query strings.
  const clean = target.split(/[#^?]/)[0].trim();
  return IMAGE_EXT.test(clean);
}

/**
 * The file a link target names: without its `#…` ending (a heading, a `^block`, or a flag such as
 * Obsidian 1.16's `#invert`), and with `%20` and the like decoded where they are an encoding.
 */
export function targetFile(target: string): string {
  const path = target.split("#")[0].trim();
  try { return decodeURI(path); } catch { return path; }
}

/** True if the target ends in `#invert`: from Obsidian 1.16, a picture to invert in dark mode. */
export function hasInvertFlag(target: string): boolean {
  return target.trim().endsWith("#invert");
}

import { clamp } from "./focus.ts";

/** Parse the pipe-separated segments that follow the link target (or fill the alt text). */
export function parseParams(segments: string[]): EmbedParams {
  const out: EmbedParams = { solo: false };
  for (const raw of segments) {
    const seg = readSegment(raw);
    if (seg.kind === "empty") continue;
    if (seg.kind === "param") {
      const key = seg.key;
      const val = seg.value ?? "";
      if (key === "solo") out.solo = true;
      else if (key === "center") out.center = true;
      else if (key === "captions") out.captions = true;
      else if (key === "caption") { if (val) out.caption = val; }
      else if (key === "focus") {
        const f = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(val);
        if (f) out.focus = { x: clamp(+f[1], 0, 100), y: clamp(+f[2], 0, 100) };
      } else if (key === "crop") {
        const c = /^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/.exec(val);
        if (c && +c[1] > 0 && +c[2] > 0) out.crop = { w: +c[1], h: +c[2] };
      } else if (key === "float") {
        // pw:float=right or pw:float=right,30 (width in percent of the column; a bad width is ignored).
        const parts = floatParts(val);
        const side = parts.side.toLowerCase();
        if (side === "left" || side === "right") {
          out.float = side;
          const n = floatWidthOf(parts.width);
          if (n !== null) out.floatWidth = clamp(Math.round(n), ...FLOAT_WIDTH_RANGE);
        }
      }
      continue; // unknown and malformed pw: params are ignored, never shown as caption
    }
    if (seg.kind === "size") { out.width = seg.width; continue; }
    if (out.caption === undefined) out.caption = seg.text;
  }
  return out;
}

/** Parse the alt text Obsidian puts on a rendered <img> (e.g. "Caption|pw:focus=30,20"). */
export function parseAlt(alt: string): EmbedParams {
  return parseParams(alt.split("|"));
}

const WIKI_EMBED = /^!\[\[([^\]|]+?)((?:\|[^\]]*)?)\]\]/;
const MD_EMBED = /^!\[([^\]]*)\]\(\s*(<[^>]+>|(?:[^()\s]|\([^()\s]*\))+)(?:\s+"[^"]*")?\s*\)/;

export function matchEmbedAt(s: string): { embed: ImageEmbed; length: number } | null {
  let m = WIKI_EMBED.exec(s);
  if (m) {
    const target = m[1].trim();
    if (!isImageTarget(target)) return null;
    const params = parseParams(m[2] ? m[2].slice(1).split("|") : []);
    return { embed: { kind: "wiki", target, params }, length: m[0].length };
  }
  m = MD_EMBED.exec(s);
  if (m) {
    let target = m[2];
    if (target.startsWith("<") && target.endsWith(">")) target = target.slice(1, -1);
    if (!isImageTarget(target)) return null;
    return { embed: { kind: "markdown", target, params: parseParams(m[1].split("|")) }, length: m[0].length };
  }
  return null;
}

/**
 * Parse a line that must contain only image embeds, side by side with or without spaces between them.
 * Returns the embeds, or null if the line has any other content.
 * With sameLine false, exactly one embed is allowed.
 */
export function parseImageLine(line: string, sameLine = false): ImageEmbed[] | null {
  let rest = line.trim();
  const embeds: ImageEmbed[] = [];
  while (rest.length) {
    const hit = matchEmbedAt(rest);
    if (!hit) return null;
    embeds.push(hit.embed);
    rest = rest.slice(hit.length).trimStart();
  }
  if (!embeds.length) return null;
  if (!sameLine && embeds.length > 1) return null;
  return embeds;
}

export interface ImageRun {
  /** Zero-based index of the first and last line of the run. */
  startLine: number;
  endLine: number;
  embeds: ImageEmbed[];
}

/** Lines that end a paragraph in Markdown without being blank (headings, lists, quotes, rules, tables). */
export const BLOCK_BOUNDARY = /^\s{0,3}(#{1,6}(\s|$)|[-*+]\s|\d+[.)]\s|>|(-{3,}|\*{3,}|_{3,})\s*$|\|)/;

/** A line that opens or closes a fenced code block (three or more backticks or tildes). */
export const FENCE_LINE = /^\s*(`{3,}|~{3,})(.*)$/;

/**
 * Follow fenced code line by line. A fence is closed only by the same character, at least as long,
 * with nothing after it, so shorter fences inside it are just code. Returns true for fence lines.
 */
export function fenceTracker(): { line(text: string): boolean; readonly open: boolean } {
  let fence: string | null = null;
  return {
    get open() { return fence !== null; },
    line(text) {
      const m = FENCE_LINE.exec(text);
      if (!m) return false;
      if (fence === null) { fence = m[1]; return true; }
      if (m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim()) { fence = null; return true; }
      return false;
    },
  };
}

/** A line's indentation in columns, a tab reaching the next multiple of four. */
function indentOf(text: string): number {
  let col = 0;
  for (const ch of text) {
    if (ch === " ") col++;
    else if (ch === "\t") col += 4 - (col % 4);
    else break;
  }
  return col;
}

const LIST_ITEM = /^\s*([-*+]|\d+[.)])\s/;

/**
 * Which lines are not the note's own text but code or properties: the frontmatter (as the editor reads
 * it, `editorBodyStart`), fenced code with its fence lines, and indented code (four columns or more after
 * a blank line, outside a list). Patchwork never treats such lines as one of its blocks (PAT-158).
 */
export function codeLines(lines: readonly string[]): boolean[] {
  const out = lines.map(() => false);
  const body = Math.min(editorBodyStart(lines), lines.length);
  for (let i = 0; i < body; i++) out[i] = true;
  const fence = fenceTracker();
  let prevBlank = true;
  let indented = false;
  let inList = false;
  for (let i = body; i < lines.length; i++) {
    const text = lines[i];
    const blank = text.trim() === "";
    if (fence.open) { fence.line(text); out[i] = true; continue; }
    if (!blank && indentOf(text) >= 4 && (indented || (prevBlank && !inList))) { out[i] = true; indented = true; prevBlank = false; continue; }
    if (fence.line(text)) { out[i] = true; indented = false; inList = false; prevBlank = false; continue; }
    if (blank) { prevBlank = true; continue; }
    indented = false;
    inList = LIST_ITEM.test(text) || (inList && indentOf(text) > 0);
    prevBlank = false;
  }
  return out;
}

/**
 * Find auto-gallery runs. A paragraph (consecutive non-blank lines) qualifies only if every
 * line in it is an image embed; any other text in the paragraph disqualifies all of it.
 * Within a qualifying paragraph, 2+ embeds form a run. Embeds sharing a line join it when sameLine;
 * without it, such a line stays as Obsidian draws it and splits the run, as pw:solo, pw:float and
 * pw:center embeds do. Frontmatter and fenced code are skipped.
 * If `stacked` is given, it receives the zero-based index of every image line that is not in a run
 * and directly follows another such line, in a paragraph where a run forms, so the editor can space
 * plain stacked images beside a gallery. A paragraph with no gallery keeps Obsidian's own spacing, as
 * Reading view leaves it.
 */
export function findImageRuns(lines: readonly string[], sameLine = false, stacked?: number[]): ImageRun[] {
  const runs: ImageRun[] = [];
  const fence = fenceTracker();
  let para: { line: number; embeds: ImageEmbed[] | null }[] = [];

  const flush = () => {
    const p = para;
    para = [];
    if (p.length === 0 || p.some((l) => l.embeds === null)) return;
    let cur: ImageRun | null = null;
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

  for (let i = editorBodyStart(lines); i < lines.length; i++) {
    const text = lines[i];
    if (fence.line(text)) { flush(); continue; }
    if (fence.open) continue;
    if (text.trim() === "" || BLOCK_BOUNDARY.test(text)) { flush(); continue; }
    para.push({ line: i, embeds: parseImageLine(text, true) });
  }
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

export interface EmbedSpan { from: number; to: number; text: string; embed: ImageEmbed }

/** Every image embed in a piece of text, with its position. Non-image embeds and plain links are skipped. */
export function findEmbedSpans(text: string): EmbedSpan[] {
  const out: EmbedSpan[] = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === "!" && text[i + 1] === "[") {
      const hit = matchEmbedAt(text.slice(i));
      if (hit) {
        out.push({ from: i, to: i + hit.length, text: text.slice(i, i + hit.length), embed: hit.embed });
        i += hit.length;
        continue;
      }
    }
    i++;
  }
  return out;
}
