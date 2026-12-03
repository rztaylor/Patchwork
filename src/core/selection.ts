// Pure: what "Insert collage" may take from the selected text, and how to put the block back
// without losing anything else. No DOM, no Obsidian imports.
import { findEmbedSpans, parseCalloutType, parseImageLine } from "./params.ts";

export interface SelectedEmbed {
  /** The embed exactly as written, so captions and settings survive. */
  text: string;
  target: string;
}

interface Line {
  raw: string;
  /** Image embeds on this line that a collage may take. */
  embeds: SelectedEmbed[];
  /** Header line of the collage this line belongs to, if any. */
  header: number | null;
}

/** Only image-only lines count: plain ones and those in a collage, never code or other quotes. */
function scan(selection: string): Line[] {
  let fenced = false;
  let header: number | null = null;
  let otherQuote = false;
  return selection.split("\n").map((raw, i) => {
    const quoted = /^\s*>/.test(raw);
    if (!quoted) { header = null; otherQuote = false; }
    const body = raw.replace(/^\s*>\s?/, "");
    if (/^\s*(```|~~~)/.test(body)) { fenced = !fenced; return { raw, embeds: [], header }; }
    const callout = quoted ? /^\[!([A-Za-z0-9_-]+)/.exec(body.trim()) : null;
    if (callout) {
      const collage = parseCalloutType(callout[1]) !== null;
      header = collage ? i : null;
      otherQuote = !collage;
    }
    const usable = !fenced && !otherQuote && parseImageLine(body, true) !== null;
    return { raw, header, embeds: usable ? findEmbedSpans(body).map((s) => ({ text: s.text, target: s.embed.target })) : [] };
  });
}

export function selectedEmbeds(selection: string): SelectedEmbed[] {
  return scan(selection).flatMap((l) => l.embeds);
}

/**
 * The text to put in place of the selection. `used` holds indexes into selectedEmbeds() of the
 * images now in the block: only those leave their old place. The block goes where the first of
 * them was, or after the selection if none was used.
 */
export function placeCollage(selection: string, block: string, used: Set<number>): string {
  const lines = scan(selection);
  let n = 0;
  let at = -1;
  const kept: (string | null)[] = lines.map((line, i) => {
    const left = line.embeds.filter(() => !used.has(n++));
    if (left.length === line.embeds.length) return line.raw;
    if (at < 0) at = line.header ?? i;
    if (!left.length) return null;
    const quote = /^\s*>\s?/.exec(line.raw)?.[0] ?? "";
    return quote + left.map((e) => e.text).join(" ");
  });
  // A collage whose images all moved into the new block leaves no empty header behind.
  lines.forEach((line, i) => {
    if (line.header !== i || at !== i) return;
    const rest = lines.some((l, j) => j !== i && l.header === i && kept[j] !== null && kept[j]!.replace(/^\s*>/, "").trim());
    if (!rest) lines.forEach((l, j) => { if (l.header === i) kept[j] = null; });
  });
  const join = (part: (string | null)[]) => part.filter((l): l is string => l !== null).join("\n").replace(/^\n+|\n+$/g, "");
  const split = at < 0 ? lines.length : at;
  return [join(kept.slice(0, split)), block, join(kept.slice(split))].filter(Boolean).join("\n\n");
}
