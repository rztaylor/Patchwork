// A button that shows only an icon: the toolbar's, the dialogs' (undo, redo, close, back, sort), the
// popover's close and a picture's remove button in the editor. The Patchwork button on a picture is made in
// Obsidian's own hover bar instead (floatControls.ts), to look like the ones beside it.
import { setIcon } from "obsidian";

export interface IconButtonOptions {
  /** Its classes, when it is not the usual toolbar button. */
  cls?: string;
  /** The browser's own hover text, when it is not the label. */
  title?: string;
}

/**
 * Add an icon button to `parent`. `label` names it, as `aria-label`, which Obsidian also shows as its tooltip.
 * The browser's own hover text (`title`) is the same words unless other ones are given, or "" for none, as on the
 * popover's Close.
 */
export function iconButton(parent: HTMLElement, icon: string, label: string, onClick: (e: MouseEvent) => void, o: IconButtonOptions = {}): HTMLButtonElement {
  const btn = parent.createEl("button", { cls: o.cls ?? "patchwork-tb-btn" });
  btn.type = "button";
  btn.setAttribute("aria-label", label);
  const title = o.title ?? label;
  if (title) btn.title = title;
  setIcon(btn, icon);
  btn.addEventListener("click", onClick);
  return btn;
}
