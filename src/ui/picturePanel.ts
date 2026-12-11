// The picture panel: the controls for one picture, the same wherever the picture is. The editor shows it
// for the selected picture of a gallery or collage, and the single-picture dialog for its one picture.
// It knows nothing about blocks: the caller says which controls apply and what each one does.
// Order, from the smallest change to the largest (spec 6.7): caption, shape and the picture's own changes
// (Position, Replace), then changes to its block (Move out, Split here), then Remove on its own.
import { CROP_PRESETS, cropChoice, type CropRatio } from "../core/params";

export interface PictureAction {
  label: string;
  /** Tooltip; says why when the action is disabled. */
  title: string;
  run: () => void;
  disabled?: boolean;
}

export interface PicturePanelOptions {
  /** The picture's name in labels, such as "image 3". */
  name: string;
  caption: {
    value: string;
    placeholder: string;
    /** Called with the trimmed caption, or null to remove it, only when it changed. */
    save: (next: string | null) => void;
  };
  /** The shape menu (`pw:crop`); left out where the layout sets the shape (collages). */
  shape?: {
    crop: CropRatio | undefined;
    title: string;
    /** Called with the ratio (`3:2`), or null for the picture's own shape. */
    save: (next: string | null) => void;
  };
  /** Open the Position view; left out where nothing is cropped. */
  position?: () => void;
  /** The hidden file input behind Replace. */
  replaceInput: HTMLInputElement;
  /** Controls of the caller's own, drawn after the shape (such as a single picture's alignment). */
  extra?: (row: HTMLElement) => void;
  /** Changes to the picture's block, smallest first (Move out, Split here). */
  blockActions?: PictureAction[];
  /** Remove, last and set apart. */
  remove?: PictureAction;
}

/** Draw the panel into `parent` and return it. */
export function picturePanel(parent: HTMLElement, o: PicturePanelOptions): HTMLElement {
  const panel = parent.createDiv({ cls: "patchwork-picture-panel", attr: { role: "group", "aria-label": capitalise(o.name) } });

  // Caption first, the most common edit: saved when you press Enter or leave the field.
  const capRow = panel.createDiv({ cls: "patchwork-actions-row" });
  capRow.createSpan({ cls: "patchwork-actions-label", text: capitalise(o.name) });
  const cap = capRow.createEl("input", { type: "text", placeholder: o.caption.placeholder });
  cap.addClass("patchwork-caption");
  cap.setAttribute("aria-label", `Caption for ${o.name}`);
  cap.value = o.caption.value;
  const saveCaption = () => {
    const next = cap.value.trim();
    if (next === o.caption.value) return;
    o.caption.save(next || null);
  };
  cap.addEventListener("change", saveCaption);
  // Tab goes on to the dialog, which keeps focus inside it; other keys stay in the field.
  cap.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") e.stopPropagation();
    if (e.key === "Enter") { e.preventDefault(); saveCaption(); }
    if (e.key === "Escape") cap.value = o.caption.value;
  });

  const row = panel.createDiv({ cls: "patchwork-actions-row" });
  if (o.shape) shapeSelect(row, o.shape);
  if (o.position) button(row, { label: "Position", title: "Choose which part of the picture stays visible when it is cropped", run: o.position });
  button(row, {
    label: "Replace…",
    title: "Pick an image from your computer or phone to replace this one. You can also paste an image.",
    run: () => o.replaceInput.click(),
  });
  row.append(o.replaceInput);
  o.extra?.(row);
  for (const a of o.blockActions ?? []) button(row, a);
  if (o.remove) {
    // The divider and Remove wrap together on narrow screens.
    const end = row.createSpan({ cls: "patchwork-actions-end" });
    end.createSpan({ cls: "patchwork-actions-divider" });
    button(end, o.remove).addClass("patchwork-remove-btn");
  }
  return panel;
}

function button(parent: HTMLElement, a: PictureAction): HTMLButtonElement {
  const btn = parent.createEl("button", { text: a.label });
  btn.type = "button";
  btn.disabled = !!a.disabled;
  btn.title = a.title;
  btn.addEventListener("click", a.run);
  return btn;
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The "Shape" menu: the picture's own shape, or one of a few fixed crops (`pw:crop`). A ratio written by
 * hand that is not on the list is shown as custom and kept until another is picked.
 */
function shapeSelect(row: HTMLElement, shape: NonNullable<PicturePanelOptions["shape"]>): void {
  const label = row.createEl("label", { cls: "patchwork-shape" });
  label.createSpan({ text: "Shape" });
  const select = label.createEl("select", { cls: "dropdown" });
  select.title = shape.title;
  select.createEl("option", { value: "", text: "Original" });
  const chosen = cropChoice(shape.crop);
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
  select.addEventListener("change", () => shape.save(select.value || null));
}
