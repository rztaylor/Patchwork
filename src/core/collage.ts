// Pure helpers for writing a collage block into a note. No DOM, no Obsidian imports.
import { collageHeaderLine } from "./header.ts";
import { isTemplateId } from "./templates.ts";

/** Make sure a link is an embed (`![[x]]` rather than `[[x]]`). */
export function ensureEmbed(link: string): string {
  return link.startsWith("!") ? link : `!${link}`;
}

/**
 * The callout block for a collage. templateId null (or an invalid id) means auto-pick.
 * Every line is quoted, so the whole block is one callout.
 */
export function buildCollageBlock(templateId: string | null, embeds: string[]): string {
  const header = collageHeaderLine(templateId && isTemplateId(templateId) ? templateId : null);
  return [header, ...embeds.map((e) => `> ${ensureEmbed(e)}`)].join("\n");
}

/**
 * Surround a block with blank lines so it stands apart from neighbouring text.
 * textBefore / textAfter are the parts of the current line left and right of the insertion point.
 * prevLine / nextLine are the neighbouring lines (undefined at the start or end of the note).
 */
export function padBlock(block: string, textBefore: string, textAfter: string, prevLine?: string, nextLine?: string): string {
  // Text on the same line needs a full blank line; an empty cursor line directly under text needs one more newline.
  const lead = textBefore.trim() ? "\n\n" : prevLine !== undefined && prevLine.trim() ? "\n" : "";
  const trail = textAfter.trim() ? "\n\n" : nextLine !== undefined && nextLine.trim() ? "\n" : "";
  return `${lead}${block}${trail}`;
}
