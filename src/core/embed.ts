// Pure: a picture's link in a note (`![[a.jpg|Caption]]`, `![Caption](a.jpg)`): the one place that recognises
// it, takes it apart and puts it back with other segments, so reading a picture and rewriting it cannot
// disagree; and what its target says. What a segment means is in `embedSegments.ts`, the settings they add up
// to in `params.ts`. No DOM, no Obsidian imports.
import { type EmbedParams, parseParams } from "./params.ts";

export interface ImageEmbed {
  kind: "wiki" | "markdown";
  /** Link target as written, without parameters (e.g. "a.jpg" or "folder/a.jpg"). */
  target: string;
  params: EmbedParams;
}

/** An address with a scheme (`https:`, or `app:` for a drawn picture), not a path in the vault, which cannot hold a colon. */
const ADDRESS_START = /^\s*[a-z][a-z\d+.-]*:/i;

/**
 * The path in a link or in a drawn picture's address, without its ending. In the vault only `#` starts one
 * (`#heading`, `#^block`, `#invert`), as in Obsidian: a `^` or `?` is part of a file's name. An address may also
 * have a query (`a.png?w=300`, or the time Obsidian adds to a file's own address).
 */
export function linkPath(link: string): string {
  return link.split(ADDRESS_START.test(link) ? /[?#]/ : "#")[0];
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif|heic|heif|tiff?)$/i;

export function isImageTarget(target: string): boolean {
  return IMAGE_EXT.test(linkPath(target).trim());
}

/**
 * The file a link target names: without its `#…` ending (a heading, a `^block`, or a flag such as
 * Obsidian 1.16's `#invert`), and with `%20` and the like decoded where they are an encoding. A web picture
 * keeps its query, which tells it from others at the same address.
 */
export function targetFile(target: string): string {
  const path = target.split("#")[0].trim();
  try { return decodeURI(path); } catch { return path; }
}

/**
 * True if the target ends in `#invert`: from Obsidian 1.16, a picture to invert in dark mode. Obsidian does so
 * only with a picture in the vault.
 */
export function hasInvertFlag(target: string): boolean {
  return !ADDRESS_START.test(target) && target.trim().endsWith("#invert");
}

/**
 * The address to load a picture from that is not in the vault, as Obsidian does: one on the web, or (`file:///…`)
 * elsewhere on this computer, which it reads through `localFiles`, its own address for files. Null for a path in the
 * vault, which is all a wikilink can be.
 */
export function addressOutsideVault(embed: ImageEmbed, localFiles: string): string | null {
  if (embed.kind === "wiki" || !ADDRESS_START.test(embed.target)) return null;
  return embed.target.replace(/^\s*file:\/\/\//i, () => localFiles);
}

// An embed never goes on past the end of its line, also where a whole block is searched at once: after a broken
// link, the lines up to the next picture would count as part of that picture, and go with it (PAT-272).
/** A wikilink embed at the start of a text: its target and its segments. */
const WIKI = /^!\[\[([^\]|\n]+?)((?:\|[^\]\n]*)?)\]\]/;
/** A markdown embed at the start of a text, as far as its address: its alt text, which holds its segments. */
const MARKDOWN = /^!\[([^\]\n]*)\]\(/;
/** The rest of a markdown embed: its address, a title if it has one, and the bracket that ends it. */
const ADDRESS = /^[^\S\n]*(<[^>\n]+>|(?:[^()\s]|\([^()\s]*\))+)(?:[^\S\n]+"[^"\n]*")?[^\S\n]*\)/;

function wikiAt(s: string): { target: string; segments: string[]; length: number } | null {
  const m = WIKI.exec(s);
  return m ? { target: m[1], segments: m[2] ? m[2].slice(1).split("|") : [], length: m[0].length } : null;
}

/** `length` is up to the address. */
function markdownAt(s: string): { segments: string[]; length: number } | null {
  const m = MARKDOWN.exec(s);
  return m ? { segments: m[1] ? m[1].split("|") : [], length: m[0].length } : null;
}

export function matchEmbedAt(s: string): { embed: ImageEmbed; length: number } | null {
  const wiki = wikiAt(s);
  if (wiki) {
    const target = wiki.target.trim();
    if (!isImageTarget(target)) return null;
    return { embed: { kind: "wiki", target, params: parseParams(wiki.segments) }, length: wiki.length };
  }
  const md = markdownAt(s);
  const address = md && ADDRESS.exec(s.slice(md.length));
  if (address) {
    let target = address[1];
    if (target.startsWith("<") && target.endsWith(">")) target = target.slice(1, -1);
    if (!isImageTarget(target)) return null;
    return { embed: { kind: "markdown", target, params: parseParams(md.segments) }, length: md.length + address[0].length };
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

/** An embed taken apart: everything before its segments, the segments, and everything after them. */
interface EmbedParts { before: string; segments: string[]; after: string; kind: "wiki" | "markdown" }

/**
 * A markdown embed's end is known here, so any address will do, also one that is not recognised within a note, as
 * Obsidian may write it for a new picture (`a((1)).jpg`): `drawableEmbed` puts that right.
 */
function splitEmbed(embed: string): EmbedParts | null {
  const wiki = wikiAt(embed);
  if (wiki?.length === embed.length) return { kind: "wiki", before: `![[${wiki.target}`, segments: wiki.segments, after: "]]" };
  const md = markdownAt(embed);
  if (!md || !embed.endsWith(")")) return null;
  // What markdownAt matched ends in `](`, which goes with the address.
  return { kind: "markdown", before: "![", segments: md.segments, after: embed.slice(md.length - 2) };
}

/**
 * A whole embed as Obsidian wrote it for a file, in a form that Obsidian draws in both views and that is recognised
 * here: in a markdown embed's address, brackets that are nested or uneven (`a((1)).jpg`) are encoded. Angle brackets
 * around the address would not do: Live Preview (1.16.2) does not draw `![](<a((1)).jpg>)`. Any other embed is
 * returned as it is.
 */
export function drawableEmbed(embed: string): string {
  const parts = splitEmbed(embed);
  if (parts?.kind !== "markdown") return embed;
  const address = parts.after.slice(2, -1);
  if (!/[()]/.test(address.replace(/\([^()]*\)/g, ""))) return embed;
  // A `%` that encodes nothing would keep the whole address from being decoded.
  const encoded = address.replace(/%(?![\da-f]{2})/gi, "%25").replace(/\(/g, "%28").replace(/\)/g, "%29");
  return `${embed.slice(0, embed.length - address.length - 1)}${encoded})`;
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
