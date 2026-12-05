// One numeric setting drawn as a label line (name, a "default" or "custom" tag, the value and a reset
// arrow when overridden) with a full-width slider below. Shared by the settings popover and the editor
// dialog, so a collage's settings look and behave the same in both.

export interface SettingSliderOptions {
  label: string;
  /** [min, max, step] */
  range: readonly [number, number, number];
  value: number;
  /** Set for a per-collage value: true when the collage has its own, false when it follows the default. */
  overridden?: boolean;
  /** Marks the slider so focus can be found again after a redraw. */
  key?: string;
  /** Accessible name of the slider; defaults to the label. */
  ariaLabel?: string;
  /** While dragging. */
  onInput: (value: number) => void;
  /** When the slider is released. */
  onChange?: (value: number) => void;
  /** Return to the default; the arrow is shown only while overridden. */
  onReset?: () => void;
  /** What the reset arrow returns to, for its tooltip; "the plugin default" if not set. */
  resetTo?: string;
}

export function settingSlider(parent: HTMLElement, o: SettingSliderOptions): HTMLInputElement {
  const [lo, hi, step] = o.range;
  const field = parent.createDiv({ cls: "pthwk-pop-field" });
  const top = field.createDiv({ cls: "pthwk-pop-fieldtop" });
  top.createSpan({ cls: "pthwk-pop-label", text: o.label });
  if (o.overridden !== undefined) top.createSpan({ cls: "pthwk-pop-tag" + (o.overridden ? " is-custom" : ""), text: o.overridden ? "custom" : "default" });
  const readout = top.createSpan({ cls: "pthwk-pop-value", text: String(o.value) });
  if (o.overridden && o.onReset) {
    const reset = top.createEl("button", { cls: "pthwk-pop-reset", text: "↺" });
    const to = o.resetTo ?? "the plugin default";
    reset.title = `Use ${to}`;
    reset.setAttribute("aria-label", `Reset ${o.label} to ${to}`);
    if (o.key) reset.dataset.key = `${o.key}:reset`;
    reset.addEventListener("click", o.onReset);
  }
  const input = field.createEl("input", { type: "range" });
  if (o.key) input.dataset.key = o.key;
  if (o.ariaLabel) input.setAttribute("aria-label", o.ariaLabel);
  input.min = String(lo); input.max = String(hi); input.step = String(step);
  input.value = String(o.value);
  input.addEventListener("input", () => {
    readout.setText(input.value);
    o.onInput(Number(input.value));
  });
  if (o.onChange) input.addEventListener("change", () => o.onChange!(Number(input.value)));
  return input;
}
