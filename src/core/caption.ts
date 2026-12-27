// Captions: which text is a picture's caption, never a file name (`shownCaption`, `noteCaption`), the CSS
// variables that style captions, and where the lightbox's sits over the picture.
// Pure; no DOM, no Obsidian.
import type { PatchworkSettings } from "./settings.ts";
import type { Size } from "./zoom.ts";
import { isImageTarget } from "./embed.ts";
import { parseAlt } from "./params.ts";

export interface CaptionBox {
  /** Pixels from the left of the screen to the picture's left edge. */
  left: number;
  /** The picture's width: a band background spans exactly this. */
  width: number;
  /** Pixels from the bottom of the screen up to the picture's bottom edge. */
  bottom: number;
  /** The picture's height: a long caption never grows taller than the picture. */
  maxHeight: number;
  /** Extra room at each side so the text stays clear of the previous and next buttons. */
  inset: number;
}

/** How far the lightbox's previous and next buttons reach in from each side of the screen (px). */
export const NAV_CLEARANCE = 60;

/**
 * The box a caption sits in: the picture's own width, on its bottom edge. The picture is centred
 * on the screen at its fitted size (`img`, before any zoom). Before the picture has loaded it has
 * no size, and the caption spans the bottom of the screen.
 */
export function captionBox(img: Size, view: Size): CaptionBox {
  const w = img.w > 0 ? Math.min(img.w, view.w) : view.w;
  const h = img.h > 0 ? Math.min(img.h, view.h) : view.h;
  const left = (view.w - w) / 2;
  return { left, width: w, bottom: (view.h - h) / 2, maxHeight: h, inset: Math.max(0, NAV_CLEARANCE - left) };
}

/** "#rrggbb" and an opacity in percent as an rgba() colour. */
export function hexToRgba(hex: string, opacityPercent: number): string {
  const n = parseInt(hex.slice(1), 16);
  const a = Math.round(opacityPercent) / 100;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** The shadow that keeps a caption without a background readable over any photo. */
export const CAPTION_SHADOW = "0 0 4px #000, 0 1px 3px #000";

const THEME_FONT = { interface: "var(--font-interface)", text: "var(--font-text)", monospace: "var(--font-monospace)" };
const GENERIC = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-serif", "ui-sans-serif", "ui-monospace", "ui-rounded"]);

/**
 * A typed font list as CSS: each name quoted, so names such as Source Serif 4 work without the
 * user knowing CSS quoting rules; generic families (serif, monospace…) stay bare.
 */
export function fontFamilyList(typed: string): string {
  return typed.split(",")
    .map((part) => part.replace(/["']/g, "").trim())
    .filter((name) => name !== "")
    .map((name) => (GENERIC.has(name.toLowerCase()) ? name.toLowerCase() : `"${name}"`))
    .join(", ");
}

/**
 * The CSS variables the stylesheet reads for the lightbox caption. A background is either behind
 * the text (pill) or across the picture (band); the other one is transparent.
 */
export function captionVariables(s: PatchworkSettings): Record<string, string> {
  const custom = s.captionFont === "custom" ? fontFamilyList(s.captionFontCustom) : "";
  const font = s.captionFont === "custom"
    ? (custom ? `${custom}, ${THEME_FONT.interface}` : THEME_FONT.interface)
    : THEME_FONT[s.captionFont];
  const bg = hexToRgba(s.captionBgColor, s.captionBgOpacity);
  return {
    "--patchwork-caption-font": font,
    "--patchwork-caption-scale": String(s.captionSize),
    "--patchwork-note-caption-scale": String(s.noteCaptionSize),
    "--patchwork-caption-color": s.captionColor,
    "--patchwork-caption-shadow": s.captionBackground === "none" ? CAPTION_SHADOW : "none",
    "--patchwork-caption-pill-bg": s.captionBackground === "pill" ? bg : "transparent",
    "--patchwork-caption-band-bg": s.captionBackground === "band" ? bg : "transparent",
  };
}

/**
 * A caption already read from a picture's parameters, unless it is only an image file name. Obsidian names a
 * picture whose link has an ending `a.jpg > invert` (for `![[a.jpg#invert]]`): that is a file name too.
 */
export function shownCaption(caption: string | undefined): string | undefined {
  return caption && !isImageTarget(caption) && !isImageTarget(caption.split(" > ")[0]) ? caption : undefined;
}

/**
 * The caption to show in the note for a rendered picture's alt text: its caption, never parameters or a bare
 * width, and not the file name Obsidian puts in the alt text of a picture that has no caption.
 */
export function noteCaption(alt: string | null): string | undefined {
  return alt ? shownCaption(parseAlt(alt).caption) : undefined;
}
