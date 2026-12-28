// The caption field of a picture, in the editor dialog (the selected image's actions) and the Picture
// dialog (PAT-166): saved when you press Enter or leave the field, and Escape puts back what was there.
// In the editor dialog the text typed so far waits in the dialog's pending save, so a redraw waits for it.
// Other keys stay in the field, so typing, Undo and Escape never reach the dialog; Tab goes on to it.

import type { PendingSave } from "../core/pendingSave";

export interface CaptionFieldOptions {
  /** The caption as saved now ("" for none). */
  value: string;
  placeholder: string;
  /** The field's name: its own label, or the id of the element that labels it. */
  label?: string;
  labelledBy?: string;
  /** Save the caption, null to clear it. Called only when it changed. */
  save(next: string | null): void;
  /** The dialog's pending save, where typed text waits; without it the field saves by itself. */
  pending?: PendingSave;
}

export function captionField(parent: HTMLElement, o: CaptionFieldOptions): HTMLInputElement {
  const cap = parent.createEl("input", { type: "text", cls: "patchwork-caption", placeholder: o.placeholder });
  if (o.label) cap.setAttribute("aria-label", o.label);
  if (o.labelledBy) cap.setAttribute("aria-labelledby", o.labelledBy);
  cap.value = o.value;
  const save = () => {
    const next = cap.value.trim();
    if (next !== o.value) o.save(next || null);
  };
  const { pending } = o;
  const done = pending ? () => pending.flush() : save;
  if (pending) cap.addEventListener("input", () => pending.hold(save));
  // Not "change" with a pending save: the browser also reports that when the field is taken off the page.
  cap.addEventListener(pending ? "blur" : "change", done);
  cap.addEventListener("keydown", (e) => {
    if (e.key === "Tab") return;
    e.stopPropagation();
    if (e.key === "Enter") { e.preventDefault(); done(); }
    if (e.key === "Escape") { e.preventDefault(); pending?.cancel(); cap.value = o.value; }
  });
  return cap;
}
