// Live Preview pieces on a single picture that can float or be centred (pw:float, pw:center): Left,
// Centre, Right and None buttons in Obsidian's own hover bar on the picture, and a hint in the space
// beside a floated picture.
// Obsidian's bar (div.embed-actions holding div.embed-action buttons) is not public API. Where it is
// missing, a bar with the same classes is made, so the buttons still sit in that corner and Obsidian's
// styles still apply.
import { setIcon } from "obsidian";

import type { Align } from "../core/float";

export type FloatSide = "left" | "right";

/**
 * Each alignment's icon: a picture (the box) and lines of text, drawn as Obsidian draws its own icons
 * (24px grid, stroked in the current colour), so they match Zoom and Edit beside them. No built-in icon
 * shows a picture with text wrapping beside it. None is not a position but the removal of one, so its
 * picture is struck through.
 */
type Shape = { rect: [x: number, y: number, w: number, h: number]; lines: string };
const CHOICES: { align: Align | null; icon: Shape; label: string }[] = [
  { align: "left", icon: { rect: [3, 4, 8, 8], lines: "M15 5h6M15 8.5h6M15 12h6M3 16h18M3 20h18" }, label: "Float picture left" },
  { align: "center", icon: { rect: [7, 3, 10, 9], lines: "M3 16h18M3 20h18" }, label: "Centre picture" },
  { align: "right", icon: { rect: [13, 4, 8, 8], lines: "M3 5h6M3 8.5h6M3 12h6M3 16h18M3 20h18" }, label: "Float picture right" },
  { align: null, icon: { rect: [5, 5, 14, 14], lines: "M3 3l18 18" }, label: "Don't float or centre picture" },
];

function drawIcon(parent: HTMLElement, { rect: [x, y, width, height], lines }: Shape): void {
  const svg = parent.createSvg("svg", {
    cls: ["svg-icon", "patchwork-align-icon"],
    attr: { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" },
  });
  svg.createSvg("rect", { attr: { x, y, width, height, rx: 1 } });
  svg.createSvg("path", { attr: { d: lines } });
}

/**
 * Obsidian hides its bar on a picture narrower than this. It decides once, when it builds the picture,
 * sometimes before the picture has a width, so the width is checked again here.
 */
const BAR_MIN_WIDTH = 80;

const handlers = new WeakMap<HTMLElement, (align: Align | null) => void>();

/**
 * Show the alignment buttons on `embed` (Obsidian's `.image-embed` element), with `align` selected
 * (undefined: None). `onPick` runs with the choice clicked; calling again updates both.
 */
export function setAlignButtons(embed: HTMLElement, align: Align | undefined, onPick: (align: Align | null) => void): void {
  handlers.set(embed, onPick);
  let group = embed.querySelector<HTMLElement>(":scope > .embed-actions > .patchwork-align");
  if (!group) {
    const bar = embed.querySelector<HTMLElement>(":scope > .embed-actions") ?? embed.createDiv({ cls: "embed-actions patchwork-own-actions" });
    group = bar.createDiv({ cls: "patchwork-align" });
    for (const choice of CHOICES) {
      // Named by aria-label, which Obsidian shows as a tooltip, like its own buttons in this bar.
      const b = group.createDiv({ cls: "embed-action patchwork-align-btn", attr: { role: "button", "aria-label": choice.label, "data-align": choice.align ?? "none" } });
      drawIcon(b, choice.icon);
      // mousedown, not click: stop the editor moving its cursor or selecting the picture.
      b.addEventListener("mousedown", (e) => { e.preventDefault(); e.stopPropagation(); });
      b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); handlers.get(embed)?.(choice.align); });
    }
    bar.prepend(group);
  }
  const current = align ?? "none";
  for (const b of Array.from(group.children) as HTMLElement[]) {
    const on = b.dataset.align === current;
    b.toggleClass("is-active", on);
    b.setAttribute("aria-pressed", String(on));
  }
  embed.toggleClass("patchwork-bar-room", embed.offsetWidth >= BAR_MIN_WIDTH);
}

/** Take the alignment buttons off a picture, and the bar if Patchwork made it. */
export function removeAlignButtons(embed: HTMLElement): void {
  const group = embed.querySelector<HTMLElement>(":scope > .embed-actions > .patchwork-align");
  const bar = group?.parentElement;
  group?.remove();
  if (bar?.hasClass("patchwork-own-actions") && bar.childElementCount === 0) bar.remove();
  embed.removeClass("patchwork-bar-room");
  handlers.delete(embed);
}

/**
 * Show the hint in the space beside a floated picture: in Live Preview the text stays below the
 * picture, and wraps there only in Reading view and print. `width` is the picture's share of the
 * column in percent. Shown only while the picture is floated (styles.css).
 */
export function setFloatHint(embed: HTMLElement, side: FloatSide, width: number): void {
  let hint = embed.querySelector<HTMLElement>(":scope > .patchwork-float-hint");
  if (!hint) {
    hint = embed.createDiv({ cls: "patchwork-float-hint", attr: { "aria-hidden": "true" } });
    hint.createDiv({ cls: "patchwork-float-hint-text", text: "Text wraps here in Reading view and print" });
    // At the foot of the box: the text below the picture moves up into this space.
    setIcon(hint.createDiv({ cls: "patchwork-float-hint-arrow" }), "arrow-up-from-line");
  }
  hint.dataset.side = side;
  // The hint is placed inside the picture, so its width is given as a share of the picture's width.
  hint.style.setProperty("--patchwork-hint-width", `calc(${Math.round(((100 - width) / width) * 100000) / 1000}% - 1em)`);
}

export function removeFloatHint(embed: HTMLElement): void {
  embed.querySelector(":scope > .patchwork-float-hint")?.remove();
}
