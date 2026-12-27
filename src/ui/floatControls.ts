// Live Preview pieces on a single picture that can float or be centred (pw:float, pw:center): a
// Patchwork button in Obsidian's own hover bar on the picture, which opens the picture menu (alignment,
// width, moving), and a hint in the space beside a floated picture.
// Obsidian's bar (div.embed-actions holding div.embed-action buttons) is not public API. Where it is
// missing, a bar with the same classes is made, so the button still sits in that corner and Obsidian's
// styles still apply.
import { setIcon } from "obsidian";

import { floatHintWidth } from "../core/float";
import { EMBED_BAR } from "../gallery/embeds";
import { PATCHWORK_ICON } from "./icons";

export type FloatSide = "left" | "right";

/**
 * Obsidian hides its bar on a picture narrower than this. It decides once, when it builds the picture,
 * sometimes before the picture has a width, so the width is checked again here.
 */
const BAR_MIN_WIDTH = 80;

const handlers = new WeakMap<HTMLElement, (button: HTMLElement) => void>();

/**
 * Show the Patchwork button on `embed` (Obsidian's `.image-embed` element). `onOpen` runs with the
 * button when it is clicked, or pressed with Enter or Space; calling again replaces it.
 */
export function setPictureButton(embed: HTMLElement, onOpen: (button: HTMLElement) => void): void {
  handlers.set(embed, onOpen);
  if (!embed.querySelector(`:scope > ${EMBED_BAR} > .patchwork-picture-button`)) {
    const bar = embed.querySelector<HTMLElement>(`:scope > ${EMBED_BAR}`) ?? embed.createDiv({ cls: "embed-actions patchwork-own-actions" });
    // Named by aria-label, which Obsidian shows as a tooltip, like its own buttons in this bar.
    const b = bar.createDiv({ cls: "embed-action patchwork-picture-button", attr: { role: "button", tabindex: "0", "aria-label": "Patchwork: align, size or edit", "aria-haspopup": "menu" } });
    setIcon(b, PATCHWORK_ICON);
    const open = (e: Event) => { e.preventDefault(); e.stopPropagation(); handlers.get(embed)?.(b); };
    // mousedown, not click: stop the editor moving its cursor or selecting the picture.
    b.addEventListener("mousedown", (e) => { e.preventDefault(); e.stopPropagation(); });
    b.addEventListener("click", open);
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") open(e); });
    bar.prepend(b);
    bar.addClass("patchwork-has-button");
  }
  embed.toggleClass("patchwork-bar-room", embed.offsetWidth >= BAR_MIN_WIDTH);
}

/** Take the Patchwork button off a picture, and the bar if Patchwork made it. */
export function removePictureButton(embed: HTMLElement): void {
  const button = embed.querySelector<HTMLElement>(`:scope > ${EMBED_BAR} > .patchwork-picture-button`);
  const bar = button?.parentElement;
  button?.remove();
  bar?.removeClass("patchwork-has-button");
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
  hint.style.setProperty("--patchwork-hint-width", `calc(${floatHintWidth(width)}% - 1em)`);
}

export function removeFloatHint(embed: HTMLElement): void {
  embed.querySelector(":scope > .patchwork-float-hint")?.remove();
}
