import type { BlockLines } from "../core/block";

type BlockKind = BlockLines["kind"];

/**
 * Small line icons that tell a collage from a gallery in the editor dialog. A collage is uneven tiles (one tall
 * tile beside two small ones); a gallery is rows of equal height. Drawn in the style of Obsidian's own icons, so
 * they follow the icon size and current text colour.
 */
const TILES: Record<BlockKind, Array<[number, number, number, number]>> = {
  collage: [[3, 3, 10, 18], [15, 3, 6, 8], [15, 13, 6, 8]],
  gallery: [[3, 4, 11, 7], [16, 4, 5, 7], [3, 13, 5, 7], [10, 13, 11, 7]],
};

const SVG_NS = "http://www.w3.org/2000/svg";

export function appendTypeIcon(parent: HTMLElement, kind: BlockKind): SVGSVGElement {
  const doc = parent.ownerDocument;
  const svg = doc.createElementNS(SVG_NS, "svg");
  const attrs: Record<string, string> = {
    class: "svg-icon patchwork-type-icon", viewBox: "0 0 24 24", width: "24", height: "24", fill: "none", stroke: "currentColor",
    "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true",
  };
  for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
  for (const [x, y, width, height] of TILES[kind]) {
    const rect = doc.createElementNS(SVG_NS, "rect");
    for (const [k, v] of Object.entries({ x, y, width, height, rx: 1.5 })) rect.setAttribute(k, String(v));
    svg.append(rect);
  }
  parent.append(svg);
  return svg;
}
