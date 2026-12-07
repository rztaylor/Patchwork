// The frame drawn inside each picture's edge in galleries and collages, as CSS variable values.
// The stylesheet draws it as an inset shadow over the picture, so it never takes layout space: row
// heights, widths, gaps and collage shapes are the same with or without it. Pure; no DOM, no Obsidian.
import type { FrameColor, FrameStyle, PatchworkSettings } from "./settings.ts";

/** Frame width for each style. */
const WIDTH: Record<FrameStyle, number> = { none: 0, hairline: 1, thick: 4 };

export interface FrameValues {
  /** Width of the frame. */
  width: string;
  /** Width of the fine edge line round a thick frame, so a white frame still shows on a white page. */
  edge: string;
  /** The colour: a variable styles.css sets for the light and the dark theme. */
  color: string;
}

export function frameValues(style: FrameStyle, color: FrameColor): FrameValues {
  return { width: `${WIDTH[style]}px`, edge: style === "thick" ? "1px" : "0px", color: `var(--patchwork-frame-${color})` };
}

/**
 * The page-wide frame variables: the collage defaults (a collage can override its own). Each gallery sets
 * its own frame on its wrapper, since a note can give its galleries their own.
 */
export function frameVariables(s: PatchworkSettings): Record<string, string> {
  const c = frameValues(s.collageFrame, s.collageFrameColor);
  return {
    "--patchwork-collage-frame-width": c.width,
    "--patchwork-collage-frame-edge": c.edge,
    "--patchwork-collage-frame-color": c.color,
  };
}
