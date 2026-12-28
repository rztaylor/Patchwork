// The label line above one setting, shared by sliders and choice rows: its name, a "default" or "custom"
// tag when it can follow a default, its value, and a reset arrow while it has its own.
import { focusKey } from "../core/focusKey";

export interface FieldHeaderOptions {
  label: string;
  /** The value as shown (a number, or the chosen word). */
  value: string;
  /** Set for a value that can follow a default: true when it has its own, false when it follows it. */
  overridden?: boolean;
  /** Marks the reset arrow (`focusKey`) so focus can be found again after a redraw. */
  key: string;
  /** Return to the default; the arrow is shown only while overridden. */
  onReset?: () => void;
}

let labels = 0;

/**
 * Add the label line to `field`; returns the value element, and the id of the label, which names the control below it
 * (`aria-labelledby`). Not aria-label: Obsidian would show that as a tooltip.
 */
export function fieldHeader(field: HTMLElement, o: FieldHeaderOptions): { labelId: string; value: HTMLElement } {
  const top = field.createDiv({ cls: "patchwork-pop-fieldtop" });
  const labelId = `patchwork-field-${++labels}`;
  top.createSpan({ cls: "patchwork-pop-label", text: o.label, attr: { id: labelId } });
  if (o.overridden !== undefined) top.createSpan({ cls: "patchwork-pop-tag" + (o.overridden ? " is-custom" : ""), text: o.overridden ? "custom" : "default" });
  const value = top.createSpan({ cls: "patchwork-pop-value", text: o.value });
  if (o.overridden && o.onReset) {
    const reset = top.createEl("button", { cls: "patchwork-pop-reset", text: "↺" });
    reset.setAttribute("aria-label", `Reset ${o.label} to the plugin default`);
    reset.dataset.key = focusKey(o.key, "reset");
    reset.addEventListener("click", o.onReset);
  }
  return { labelId, value };
}
