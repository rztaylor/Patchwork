// Pure: the page-wide styling Patchwork puts on every window's body from the plugin settings: the CSS
// variables its stylesheet reads, and the classes that switch features drawn by CSS alone. Setting and
// removing both use these lists, so turning the plugin off leaves nothing behind.
import { captionVariables } from "./caption.ts";
import { frameVariables } from "./frame.ts";
import type { PatchworkSettings } from "./settings.ts";

/** Every body CSS variable and its value. The names are the same whatever the settings. */
export function pageVariables(s: PatchworkSettings): Record<string, string> {
  return {
    "--patchwork-collage-gap": `${s.collageGap}px`,
    "--patchwork-collage-radius": `${s.collageRadius}px`,
    "--patchwork-max-height": `${s.maxHeight}px`,
    ...captionVariables(s),
    ...frameVariables(s),
  };
}

/** Every body class and whether it is on. The names are the same whatever the settings. */
export function pageClasses(s: PatchworkSettings): Record<string, boolean> {
  return { "patchwork-limit-height": s.limitHeight };
}
