// Icons drawn for Patchwork, registered with Obsidian so menus and buttons can name them like built-in
// ones. Drawn on Obsidian's 24px grid and stroked in the current colour, so they match its own icons;
// Obsidian gives a registered icon a 100-unit box, so each is scaled up to fill it.
import { addIcon } from "obsidian";

/** A picture (the box) and lines of text. No built-in icon shows a picture with text beside it. */
type Shape = { rect: [x: number, y: number, w: number, h: number]; lines: string };

const SHAPES: Record<string, Shape> = {
  // Uneven patches, as in a collage: Patchwork itself.
  "patchwork": { rect: [3, 3, 18, 18], lines: "M3 11h10M13 3v18M13 15h8" },
  "patchwork-float-left": { rect: [3, 4, 8, 8], lines: "M15 5h6M15 8.5h6M15 12h6M3 16h18M3 20h18" },
  "patchwork-center": { rect: [7, 3, 10, 9], lines: "M3 16h18M3 20h18" },
  "patchwork-float-right": { rect: [13, 4, 8, 8], lines: "M3 5h6M3 8.5h6M3 12h6M3 16h18M3 20h18" },
  // None is not a position but the removal of one, so its picture is struck through.
  "patchwork-no-align": { rect: [5, 5, 14, 14], lines: "M3 3l18 18" },
};

export function registerIcons(): void {
  for (const [name, { rect: [x, y, w, h], lines }] of Object.entries(SHAPES)) {
    addIcon(name, `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1"/><path d="${lines}"/></g>`);
  }
}
