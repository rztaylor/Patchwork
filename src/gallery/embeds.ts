// Reading a picture Obsidian has drawn: whether an element is an image embed, its <img>, its `pw:`
// parameters and caption from the alt text, its name and its shape. Galleries, floats, collages and
// the lightbox all read drawn pictures through here, so a change in how Obsidian draws embeds is
// fixed in one place.
import { noteCaption } from "../core/caption";
import { pictureName } from "../core/keyboard";
import { isImageTarget } from "../core/embed";
import { parseAlt } from "../core/params";
import { inNoteOrder } from "../core/zoom";

/** Obsidian's element for a drawn image embed, in Reading view and Live Preview. */
export const IMAGE_EMBED = ".internal-embed.image-embed";
/** Any embed Obsidian draws (image, media, note). */
export const EMBED = ".internal-embed";
/** The embeds Obsidian draws in a rendered callout for pictures and other media, each holding an <img> once loaded. */
export const MEDIA_EMBEDS = "span.internal-embed.image-embed, span.internal-embed.media-embed";
/**
 * A collage callout as Obsidian draws it (`> [!collage…]`), in either view. The stylesheet repeats it in
 * its own rules (styles.css), and must change with it.
 */
export const COLLAGE_CALLOUT = '.callout[data-callout^="collage"]';
/** The editor (Live Preview) a drawn element is in, for `closest`; Reading view has none around it. */
export const EDITOR = ".cm-editor";
/** Obsidian's hover bar on an image embed in the editor, a child of the embed's element. Not public API. */
export const EMBED_BAR = ".embed-actions";

/** The element Obsidian draws for an image embed: an `<img>`, or an embed marked as, holding or linking an image. */
export function isImageEmbed(node: Element): boolean {
  if (node.tagName === "IMG") return true;
  if (!node.matches("span.internal-embed, span.image-embed, div.internal-embed")) return false;
  // A not-yet-rendered embed has no <img> yet; accept it if it is marked as an image embed.
  return node.classList.contains("image-embed") || !!node.querySelector("img") || isImageTarget(node.getAttribute("src") ?? "");
}

/** Embeds that show something with pictures of its own: a note, a canvas or a base. */
const CONTAINER_EMBEDS = ".markdown-embed, .canvas-embed, .bases-embed";

/**
 * The embed element that holds an <img> (Obsidian's span), or the <img> itself when it stands alone, as a
 * web picture does. A web picture in an embedded note stands alone too: that embed is the note's.
 */
export function embedHost(img: HTMLImageElement): HTMLElement {
  const embed = img.closest<HTMLElement>(`span${EMBED}`);
  return embed && !embed.matches(CONTAINER_EMBEDS) ? embed : img;
}

/**
 * Whether an element inside `block` (a picture, an embed, or anything else in it) is the block's own, and
 * not part of a note or the like that the block embeds.
 */
export function isOwn(block: Element, el: Element): boolean {
  let outermost: Element | null = null;
  for (let n: Element | null = el; n && n !== block; n = n.parentElement) if (n.matches(EMBED)) outermost = n;
  return !outermost || (outermost === el.closest(EMBED) && !outermost.matches(CONTAINER_EMBEDS));
}

/**
 * What a collage's content (`.callout-content`) embeds itself, in note order: its pictures, and the boxes Obsidian
 * draws for missing files and videos. `collage/` writes each one's place on it before moving any.
 */
export function ownEmbeds(content: Element): HTMLElement[] {
  const drawn = Array.from(content.querySelectorAll<HTMLElement>(`span${EMBED}, img`)).filter((el) => isOwn(content, el));
  const hosts = new Set(drawn.map((el) => (el.tagName === "IMG" ? embedHost(el as HTMLImageElement) : el)));
  return inNoteOrder([...hosts], (host) => (host.dataset.patchworkPlace === undefined ? notePlace(host) : Number(host.dataset.patchworkPlace)));
}

/** The <img> of a drawn picture, or null until Obsidian has added it. */
export function imageIn(host: Element): HTMLImageElement | null {
  return host.tagName === "IMG" ? (host as HTMLImageElement) : host.querySelector("img");
}

/** The alt text Obsidian gives a drawn picture: the embed's, else its image's. */
export function embedAlt(host: Element): string {
  return host.getAttribute("alt") ?? imageIn(host)?.alt ?? "";
}

/** A drawn picture's `pw:` parameters and caption, read from its alt text. */
export function embedParams(host: Element): ReturnType<typeof parseAlt> {
  return parseAlt(embedAlt(host));
}

/** The caption to show for a drawn picture: never parameters, a width or a file name. */
export function embedCaption(host: Element): string | undefined {
  return noteCaption(embedAlt(host));
}

/** A drawn picture's name for screen readers: its caption, else its file name. */
export function embedName(host: Element): string {
  return pictureName(host.getAttribute("alt"), host.getAttribute("src") ?? imageIn(host)?.src ?? "");
}

/** A loaded image's shape (width / height), or NaN until it has loaded. */
export function naturalAspect(img: HTMLImageElement | null): number {
  return img && img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : NaN;
}

/**
 * A drawn picture's place in its block's note order, where the page holds it elsewhere (a collage
 * draws its cells band by band); `undefined` where the page order is the note order.
 */
export function notePlace(el: Element): number | undefined {
  const place = el.closest<HTMLElement>("[data-patchwork-index]")?.dataset.patchworkIndex;
  return place === undefined ? undefined : Number(place);
}
