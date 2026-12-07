// A setting chosen from a short list, drawn as a row of buttons: words for the frame style, colour
// swatches for the frame colour. Shared by the settings popover and the settings tab, so both look
// and behave the same. In the popover it can carry the same label line as a slider (a "default" or
// "custom" tag and a reset arrow).
import { COLLAGE_CAPTIONS, FRAME_COLORS, FRAME_STYLES, GALLERY_CAPTIONS, type CollageCaptions, type FrameColor, type FrameStyle, type GalleryCaptions } from "../core/settings";

export interface Choice<T extends string> { value: T; label: string; title?: string; swatch?: boolean }

export const FRAME_STYLE_CHOICES: Choice<FrameStyle>[] = FRAME_STYLES.map((value) => ({
  value, label: { none: "None", hairline: "Hairline", thick: "Thick" }[value],
}));

export const FRAME_COLOR_CHOICES: Choice<FrameColor>[] = FRAME_COLORS.map((value) => ({
  value, swatch: true,
  label: { auto: "Auto", white: "White", black: "Black", grey: "Grey", accent: "Accent" }[value],
  title: {
    auto: "Auto: follows the theme",
    white: "White, like a photo print",
    black: "Black, like a gallery mount",
    grey: "Grey",
    accent: "Your accent colour",
  }[value],
}));

const CAPTION_LABELS = { lightbox: "Lightbox", under: "Underneath", overlay: "Overlaid" } as const;
const CAPTION_TITLES = {
  lightbox: "Captions show only in the lightbox",
  under: "Captions show underneath the pictures, one line each",
  overlay: "Captions show on the pictures, at most two lines each",
} as const;

export const GALLERY_CAPTION_CHOICES: Choice<GalleryCaptions>[] = GALLERY_CAPTIONS.map((value) => ({
  value, label: CAPTION_LABELS[value], title: CAPTION_TITLES[value],
}));

/** Collages have no "underneath": their cells have fixed shapes. */
export const COLLAGE_CAPTION_CHOICES: Choice<CollageCaptions>[] = COLLAGE_CAPTIONS.map((value) => ({
  value, label: CAPTION_LABELS[value], title: CAPTION_TITLES[value],
}));

/**
 * The row of buttons, one per choice, with the current one pressed. Each button is marked with
 * `${key}:${value}` so focus can be found again after a redraw.
 */
export function choiceButtons<T extends string>(parent: HTMLElement, o: {
  label: string; choices: Choice<T>[]; value: T; key?: string; onPick: (v: T) => void;
  /** Id of a visible element naming the row. Without one the row gets aria-label, which Obsidian shows as a tooltip. */
  labelledBy?: string;
}): HTMLElement {
  const row = parent.createDiv({ cls: "patchwork-choices" });
  row.setAttribute("role", "group");
  if (o.labelledBy) row.setAttribute("aria-labelledby", o.labelledBy);
  else row.setAttribute("aria-label", o.label);
  for (const c of o.choices) {
    const btn = row.createEl("button", { cls: c.swatch ? "patchwork-swatch" : "patchwork-choice" });
    if (c.swatch) {
      btn.dataset.color = c.value;
      btn.createSpan({ cls: "patchwork-sr-only", text: c.label });
    } else btn.setText(c.label);
    // Named by its text (a hidden one for a swatch), not aria-label: Obsidian shows that as a tooltip.
    if (c.title) btn.title = c.title;
    const on = c.value === o.value;
    btn.toggleClass("is-active", on);
    btn.setAttribute("aria-pressed", String(on));
    if (o.key) btn.dataset.key = `${o.key}:${c.value}`;
    btn.addEventListener("click", () => { if (c.value !== o.value) o.onPick(c.value); });
  }
  return row;
}

/** One chosen setting in the popover: the label line (as a slider has) above the row of buttons. */
export function choiceField<T extends string>(parent: HTMLElement, o: {
  label: string; choices: Choice<T>[]; value: T; key: string;
  /** Set for a per-collage value: true when the collage has its own, false when it follows the default. */
  overridden?: boolean;
  onPick: (v: T) => void;
  onReset?: () => void;
}): HTMLElement {
  const field = parent.createDiv({ cls: "patchwork-pop-field" });
  const top = field.createDiv({ cls: "patchwork-pop-fieldtop" });
  const label = top.createSpan({ cls: "patchwork-pop-label", text: o.label });
  label.id = `patchwork-choice-${++choiceLabels}`;
  if (o.overridden !== undefined) top.createSpan({ cls: "patchwork-pop-tag" + (o.overridden ? " is-custom" : ""), text: o.overridden ? "custom" : "default" });
  top.createSpan({ cls: "patchwork-pop-value", text: o.choices.find((c) => c.value === o.value)?.label ?? "" });
  if (o.overridden && o.onReset) {
    const reset = top.createEl("button", { cls: "patchwork-pop-reset", text: "↺" });
    reset.title = "Use the plugin default";
    reset.setAttribute("aria-label", `Reset ${o.label} to the plugin default`);
    reset.dataset.key = `${o.key}:reset`;
    reset.addEventListener("click", o.onReset);
  }
  choiceButtons(field, { ...o, labelledBy: label.id });
  return field;
}

let choiceLabels = 0;
