// The editor dialog's actions for the selected image: its shape (a gallery picture), Position, Replace,
// Split here and Move out (a block in the note; Move out for a gallery), Remove, and its caption.
import { Notice } from "obsidian";
import { CROP_PRESETS, cropChoice, type CropRatio } from "../core/params";
import { setCaptionOnEmbed, setParamOnEmbed } from "../core/embedEdit";
import { canRemove, MIN_IMAGES } from "../core/arrange";
import type { PanelContext } from "./panelContext";
import { captionField } from "./captionField";
import type { Block } from "./panelSource";

export interface ImageActionOptions {
  block: Block;
  /** The selected image. */
  index: number;
  /** Open the Position view for it. */
  position: () => void;
  /** The hidden file input behind Replace. */
  replaceInput: HTMLInputElement;
  /** Split the block before it. */
  split: () => void;
  /** Move it out of its gallery. */
  takeOut: () => void;
  remove: () => void;
  /** Where the caption row goes; `actions` when not given. */
  captionParent?: HTMLElement;
}

/** Draw the actions into `actions`: a row of buttons, then the caption field (in `captionParent` if given). */
export function imageActions(actions: HTMLElement, ctx: PanelContext, o: ImageActionOptions): void {
  const { block: b, index: i } = o;
  const row = actions.createDiv({ cls: "patchwork-actions-row" });
  row.createSpan({ cls: "patchwork-actions-label", text: "Image actions:" });
  const textBtn = (label: string, title: string, onClick: () => void, opts: { disabled?: boolean; cls?: string; parent?: HTMLElement } = {}) => {
    const btn = (opts.parent ?? row).createEl("button", { text: label, cls: opts.cls });
    btn.type = "button";
    btn.disabled = !!opts.disabled;
    btn.title = title;
    btn.addEventListener("click", onClick);
  };
  const crop = b.spans[i].embed.params.crop;
  // A gallery draft's only image goes in as a single image: no lightbox, and its caption shows as a picture's does.
  const single = ctx.isDraft && b.kind === "gallery" && b.spans.length === 1;
  if (b.kind === "gallery") shapeSelect(row, ctx, i, crop, single);
  // Gallery rows show whole pictures, so only an image given a shape has something to position.
  if (b.kind === "collage" || crop) {
    textBtn("Position", "Choose which part of the picture stays visible when it is cropped", o.position);
  }
  textBtn("Replace…", "Pick an image from your computer or phone to replace this one. You can also paste an image.",
    () => o.replaceInput.click());
  row.append(o.replaceInput);
  // From the smallest change to the largest, then Remove: Move out (one picture) before Split here.
  if (b.kind === "gallery" && !ctx.isDraft) {
    textBtn("Move out", "Move this image out of the gallery, onto its own line just below it", o.takeOut);
  }
  // A new block is inserted as one block, so it is not split.
  if (!ctx.isDraft) {
    textBtn("Split here", i < 1
      ? "This is the first image, so there is nothing before it to split from"
      : `Move this image and the ones after it into a new ${b.kind} below this one`,
      o.split, { disabled: i < 1 });
  }
  const tooFew = !canRemove(b.spans.length, ctx.isDraft);
  // The divider and Remove wrap together on narrow screens.
  const end = row.createSpan({ cls: "patchwork-actions-end" });
  end.createSpan({ cls: "patchwork-actions-divider" });
  textBtn("Remove", tooFew ? `Needs at least ${MIN_IMAGES} images` : ctx.isDraft ? "Remove this image" : "Remove from this note (the file stays in your vault)",
    o.remove, { disabled: tooFew, cls: "patchwork-remove-btn", parent: end });
  const capRow = (o.captionParent ?? actions).createDiv({ cls: "patchwork-actions-row" });
  captionField(capRow, {
    value: b.spans[i].embed.params.caption ?? "",
    placeholder: single ? "Add a caption" : `Caption for image ${i + 1} (shown in the lightbox)`,
    label: `Caption for image ${i + 1}`,
    save: (next) => ctx.editPicture(i, (t, at) => setCaptionOnEmbed(t, at, next)),
    pending: ctx.pending,
  });
}

/**
 * The "Shape" menu for a gallery image: its own shape, or one of a few fixed crops (`pw:crop`).
 * A ratio written by hand that is not on the list is shown as custom and kept until another is picked.
 */
function shapeSelect(row: HTMLElement, ctx: PanelContext, i: number, crop: CropRatio | undefined, single: boolean): void {
  const label = row.createEl("label", { cls: "patchwork-shape" });
  label.createSpan({ text: "Shape" });
  const select = label.createEl("select", { cls: "dropdown" });
  select.title = single ? "Crop this picture to a fixed shape. The image file is not changed." : "Crop this picture to a fixed shape in the gallery. The lightbox still shows all of it.";
  select.createEl("option", { value: "", text: "Original" });
  const chosen = cropChoice(crop);
  if (chosen.custom) select.createEl("option", { value: chosen.value, text: `${chosen.value} (custom)` });
  const groups = new Map<string, HTMLElement>();
  for (const p of CROP_PRESETS) {
    let parent: HTMLElement = select;
    if (p.group) {
      if (!groups.has(p.group)) groups.set(p.group, select.createEl("optgroup", { attr: { label: p.group } }));
      parent = groups.get(p.group)!;
    }
    parent.createEl("option", { value: p.value, text: p.label });
  }
  select.value = chosen.value;
  select.addEventListener("change", () => {
    // Redrawn with its menu open: `i` was this drawing's number.
    if (!select.isConnected) { new Notice("The editor was redrawn while the menu was open, so the shape was not changed. Pick it again."); return; }
    const next = select.value || null;
    ctx.editPicture(i, (t, at) => setParamOnEmbed(t, at, "crop", next));
  });
}
