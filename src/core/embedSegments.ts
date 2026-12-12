// The `|`-separated segments of an image embed (`![[a.jpg|Caption|pw:focus=30,20|300]]`, or a
// markdown embed's alt text): the one grammar that reading a picture's settings and every edit to
// them go through, so the two can never disagree (PAT-163). Pure, no DOM, no Obsidian imports.

/** A floated picture's width, in percent of the column: the range the parser clamps to and the settings allow. */
export const FLOAT_WIDTH_RANGE = [20, 60] as const;

/** One segment, as Patchwork and Obsidian read it. */
export type Segment =
  /** A Patchwork setting (`pw:key` or `pw:key=value`). `key` is lower case; "" for a malformed one, which is ignored. */
  | { kind: "param"; key: string; value: string | undefined }
  /** Obsidian's own size (`300` or `300x200`). Obsidian reads it only as the last segment. */
  | { kind: "size"; width: number; height: number | undefined }
  /** Anything else: the caption, if it is the first. */
  | { kind: "text"; text: string }
  | { kind: "empty" };

/** What a segment says. Every `pw:` segment is a setting, never a caption, even one Patchwork does not know. */
export function readSegment(raw: string): Segment {
  const seg = raw.trim();
  if (!seg) return { kind: "empty" };
  if (/^pw:/i.test(seg)) {
    const m = /^pw:([a-z]+)(?:=(.*))?$/i.exec(seg);
    return m ? { kind: "param", key: m[1].toLowerCase(), value: m[2]?.trim() } : { kind: "param", key: "", value: undefined };
  }
  const w = /^(\d+)(?:x(\d+))?$/.exec(seg);
  if (w) return { kind: "size", width: +w[1], height: w[2] ? +w[2] : undefined };
  return { kind: "text", text: seg };
}

/** True if the segment is the Patchwork setting `key` (lower case). */
export function isParam(raw: string, key: string): boolean {
  const s = readSegment(raw);
  return s.kind === "param" && s.key === key;
}

/** True if the segment is Obsidian's size. */
export function isSize(raw: string): boolean {
  return readSegment(raw).kind === "size";
}

/** True if the segment is text that can be a caption (not a setting, a size or blank). */
export function isText(raw: string): boolean {
  return readSegment(raw).kind === "text";
}

/** `segments` with `seg` added last, but before a size at the end, which must stay last for Obsidian to read it. */
export function addBeforeSize(segments: readonly string[], seg: string): string[] {
  const sized = segments.length > 0 && isSize(segments[segments.length - 1]);
  return sized ? [...segments.slice(0, -1), seg, segments[segments.length - 1]] : [...segments, seg];
}

/**
 * `pw:float`'s value taken apart: the side before the first comma (trimmed), and the width after it up to
 * any second one, as written, so an edit that keeps it keeps its spacing.
 */
export function floatParts(value: string): { side: string; width: string } {
  const [side = "", width = ""] = value.split(",", 2);
  return { side: side.trim(), width };
}

/** A float width as written (`30` or `30%`), unclamped, or null when it is not one. */
export function floatWidthOf(text: string): number | null {
  const n = /^(\d+(?:\.\d+)?)\s*%?$/.exec(text.trim());
  return n ? +n[1] : null;
}

/** An embed taken apart: everything before its segments, the segments, and everything after them. */
interface EmbedParts { before: string; segments: string[]; after: string; kind: "wiki" | "markdown" }

const WIKI = /^!\[\[([^\]|]+?)((?:\|[^\]]*)?)\]\]$/;
const MARKDOWN = /^!\[([^\]]*)\]\(([\s\S]*)\)$/;

function splitEmbed(embed: string): EmbedParts | null {
  const wiki = WIKI.exec(embed);
  if (wiki) return { kind: "wiki", before: `![[${wiki[1]}`, segments: wiki[2] ? wiki[2].slice(1).split("|") : [], after: "]]" };
  const md = MARKDOWN.exec(embed);
  if (md) return { kind: "markdown", before: "![", segments: md[1] ? md[1].split("|") : [], after: `](${md[2]})` };
  return null;
}

/** The segments of a whole embed: after a wikilink's target, or a markdown embed's alt text. Empty for anything else. */
export function segmentsOf(embed: string): string[] {
  return splitEmbed(embed)?.segments ?? [];
}

/**
 * Rewrite an embed's segments, leaving its link (and a markdown embed's title) exactly as written. Text that
 * is not a whole embed is returned unchanged, so a malformed embed is never damaged.
 */
export function mapSegments(embed: string, apply: (segments: string[]) => string[]): string {
  const parts = splitEmbed(embed);
  if (!parts) return embed;
  const next = apply(parts.segments);
  if (parts.kind === "wiki") return `${parts.before}${next.length ? "|" + next.join("|") : ""}${parts.after}`;
  return `${parts.before}${next.join("|")}${parts.after}`;
}
