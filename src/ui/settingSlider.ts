// One numeric setting drawn as a label line (name, a "default" or "custom" tag, the value and a reset
// arrow when overridden) with a full-width slider below. Shared by the settings popover and the editor
// dialog, so a collage's settings look and behave the same in both.
import { focusKey } from "../core/focusKey";
import { fieldHeader } from "./fieldHeader";

export interface SettingSliderOptions {
  label: string;
  /** [min, max, step] */
  range: readonly [number, number, number];
  value: number;
  /** Set for a per-collage value: true when the collage has its own, false when it follows the default. */
  overridden?: boolean;
  /** Marks the slider and its reset arrow (`focusKey`) so focus can be found again after a redraw. */
  key: string;
  /** While dragging. */
  onInput: (value: number) => void;
  /** When the slider is released. */
  onChange?: (value: number) => void;
  /** Return to the default; the arrow is shown only while overridden. */
  onReset?: () => void;
}

export function settingSlider(parent: HTMLElement, o: SettingSliderOptions): HTMLInputElement {
  const [lo, hi, step] = o.range;
  const field = parent.createDiv({ cls: "patchwork-pop-field" });
  const { labelId, value: readout } = fieldHeader(field, { label: o.label, value: String(o.value), overridden: o.overridden, key: o.key, onReset: o.onReset });
  const input = field.createEl("input", { type: "range" });
  input.dataset.key = focusKey(o.key);
  input.setAttribute("aria-labelledby", labelId);
  input.min = String(lo); input.max = String(hi); input.step = String(step);
  input.value = String(o.value);
  input.addEventListener("input", () => {
    readout.setText(input.value);
    o.onInput(Number(input.value));
  });
  if (o.onChange) input.addEventListener("change", () => o.onChange!(Number(input.value)));
  return input;
}
