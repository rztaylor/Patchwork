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
  return { width: `${WIDTH[style]}px`, edge: style === "thick" ? "1px" : "0px", color: `var(--pthwk-frame-${color})` };
}

/** The page-wide frame variables: galleries, and collage defaults (a collage can override its own). */
export function frameVariables(s: PatchworkSettings): Record<string, string> {
  const g = frameValues(s.frame, s.frameColor);
  const c = frameValues(s.collageFrame, s.collageFrameColor);
  return {
    "--pthwk-frame-width": g.width,
    "--pthwk-frame-edge": g.edge,
    "--pthwk-frame-color": g.color,
    "--pthwk-collage-frame-width": c.width,
    "--pthwk-collage-frame-edge": c.edge,
    "--pthwk-collage-frame-color": c.color,
  };
}
