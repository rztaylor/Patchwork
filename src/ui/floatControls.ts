// The Patchwork button on a single picture that can float or be centred (pw:float, pw:center) in Live
// Preview: in Obsidian's own hover bar on the picture, it opens the picture menu (alignment, width, moving).
// Obsidian's bar (div.embed-actions holding div.embed-action buttons) is not public API. Where it is
// missing, a bar with the same classes is made, so the button still sits in that corner and Obsidian's
// styles still apply.
import { setIcon } from "obsidian";

import { EMBED_BAR } from "../gallery/embeds";
import { PATCHWORK_ICON } from "./icons";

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
