// Live Preview pieces on a single picture that can float (pw:float): Left, None and Right buttons in
// Obsidian's own hover bar on the picture, and a hint in the space beside a floated picture.
// Obsidian's bar (div.embed-actions holding div.embed-action buttons) is not public API. Where it is
// missing, a bar with the same classes is made, so the buttons still sit in that corner and Obsidian's
// styles still apply.
import { setIcon } from "obsidian";

export type FloatSide = "left" | "right";

const CHOICES: { side: FloatSide | null; icon: string; label: string }[] = [
  { side: "left", icon: "align-start-vertical", label: "Float picture left" },
  { side: null, icon: "image", label: "Don't float picture" },
  { side: "right", icon: "align-end-vertical", label: "Float picture right" },
];

/**
 * Obsidian hides its bar on a picture narrower than this. It decides once, when it builds the picture,
 * sometimes before the picture has a width, so the width is checked again here.
 */
const BAR_MIN_WIDTH = 80;

const handlers = new WeakMap<HTMLElement, (side: FloatSide | null) => void>();

/**
 * Show the alignment buttons on `embed` (Obsidian's `.image-embed` element), with `side` selected
 * (undefined: None). `onPick` runs with the side clicked; calling again updates both.
 */
export function setAlignButtons(embed: HTMLElement, side: FloatSide | undefined, onPick: (side: FloatSide | null) => void): void {
  handlers.set(embed, onPick);
  let group = embed.querySelector<HTMLElement>(":scope > .embed-actions > .pthwk-align");
  if (!group) {
    const bar = embed.querySelector<HTMLElement>(":scope > .embed-actions") ?? embed.createDiv({ cls: "embed-actions pthwk-own-actions" });
    group = bar.createDiv({ cls: "pthwk-align" });
    for (const choice of CHOICES) {
      // Named by aria-label, which Obsidian shows as a tooltip, like its own buttons in this bar.
      const b = group.createDiv({ cls: "embed-action pthwk-align-btn", attr: { role: "button", "aria-label": choice.label, "data-side": choice.side ?? "none" } });
      setIcon(b, choice.icon);
      // mousedown, not click: stop the editor moving its cursor or selecting the picture.
      b.addEventListener("mousedown", (e) => { e.preventDefault(); e.stopPropagation(); });
      b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); handlers.get(embed)?.(choice.side); });
    }
    bar.prepend(group);
  }
  const current = side ?? "none";
  for (const b of Array.from(group.children) as HTMLElement[]) {
    const on = b.dataset.side === current;
    b.toggleClass("is-active", on);
    b.setAttribute("aria-pressed", String(on));
  }
  embed.toggleClass("pthwk-bar-room", embed.offsetWidth >= BAR_MIN_WIDTH);
}

/** Take the alignment buttons off a picture, and the bar if Patchwork made it. */
export function removeAlignButtons(embed: HTMLElement): void {
  const group = embed.querySelector<HTMLElement>(":scope > .embed-actions > .pthwk-align");
  const bar = group?.parentElement;
  group?.remove();
  if (bar?.hasClass("pthwk-own-actions") && bar.childElementCount === 0) bar.remove();
  embed.removeClass("pthwk-bar-room");
  handlers.delete(embed);
}

/**
 * Show the hint in the space beside a floated picture: in Live Preview the text stays below the
 * picture, and wraps there only in Reading view and print. `width` is the picture's share of the
 * column in percent. Shown only while the picture is floated (styles.css).
 */
export function setFloatHint(embed: HTMLElement, side: FloatSide, width: number): void {
  let hint = embed.querySelector<HTMLElement>(":scope > .pthwk-float-hint");
  if (!hint) {
    hint = embed.createDiv({ cls: "pthwk-float-hint", attr: { "aria-hidden": "true" } });
    setIcon(hint.createDiv({ cls: "pthwk-float-hint-icon" }), "wrap-text");
    hint.createDiv({ cls: "pthwk-float-hint-text", text: "Text wraps here in Reading view and print" });
  }
  hint.dataset.side = side;
  // The hint is placed inside the picture, so its width is given as a share of the picture's width.
  hint.style.setProperty("--pthwk-hint-width", `calc(${Math.round(((100 - width) / width) * 100000) / 1000}% - 1em)`);
}

export function removeFloatHint(embed: HTMLElement): void {
  embed.querySelector(":scope > .pthwk-float-hint")?.remove();
}
