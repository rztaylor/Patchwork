// The editor dialog's icons for a collage and a gallery.
import type { BlockKind } from "../core/block";

/**
 * Small line icons that tell a collage from a gallery in the editor dialog. A collage is uneven tiles (one tall
 * tile beside two small ones); a gallery is rows of equal height. Drawn in the style of Obsidian's own icons, so
 * they follow the icon size and current text colour.
 */
const TILES: Record<BlockKind, Array<[number, number, number, number]>> = {
  collage: [[3, 3, 10, 18], [15, 3, 6, 8], [15, 13, 6, 8]],
  gallery: [[3, 4, 11, 7], [16, 4, 5, 7], [3, 13, 5, 7], [10, 13, 11, 7]],
};

export function appendTypeIcon(parent: HTMLElement, kind: BlockKind): SVGSVGElement {
  const svg = parent.createSvg("svg", { attr: {
    class: "svg-icon patchwork-type-icon", viewBox: "0 0 24 24", width: "24", height: "24", fill: "none", stroke: "currentColor",
    "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true",
  } });
  for (const [x, y, width, height] of TILES[kind]) svg.createSvg("rect", { attr: { x, y, width, height, rx: 1.5 } });
  return svg;
}
