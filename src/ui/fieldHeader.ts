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
  key?: string;
  /** Return to the default; the arrow is shown only while overridden. */
  onReset?: () => void;
}

/** Add the label line to `field`; returns its label and value elements. */
export function fieldHeader(field: HTMLElement, o: FieldHeaderOptions): { label: HTMLElement; value: HTMLElement } {
  const top = field.createDiv({ cls: "patchwork-pop-fieldtop" });
  const label = top.createSpan({ cls: "patchwork-pop-label", text: o.label });
  if (o.overridden !== undefined) top.createSpan({ cls: "patchwork-pop-tag" + (o.overridden ? " is-custom" : ""), text: o.overridden ? "custom" : "default" });
  const value = top.createSpan({ cls: "patchwork-pop-value", text: o.value });
  if (o.overridden && o.onReset) {
    const reset = top.createEl("button", { cls: "patchwork-pop-reset", text: "↺" });
    reset.title = "Use the plugin default";
    reset.setAttribute("aria-label", `Reset ${o.label} to the plugin default`);
    if (o.key) reset.dataset.key = focusKey(o.key, "reset");
    reset.addEventListener("click", o.onReset);
  }
  return { label, value };
}
