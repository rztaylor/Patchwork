// The picture panel: one picture's settings as labelled sections, one under another: Caption, Show caption, Alignment,
// Width (only while floated), Shape and Replace. Each choice is a row of buttons with the current one
// pressed. It knows nothing about notes: it draws a PictureState and reports each change.
import { widthChoices, type CaptionShow, type PictureChange, type PictureState } from "../core/picture";
import type { Align } from "../core/float";
import { choiceButtons, type Choice } from "./choiceField";

export interface PicturePanelOptions {
  state: PictureState;
  /** The float width a new float gets, marked "(default)". */
  defaultWidth: number;
  change: (c: PictureChange) => void;
  /** Open the file picker behind Replace. */
  replace: () => void;
}

const ALIGN_CHOICES: Choice<string>[] = [
  { value: "none", label: "None", title: "In line with the text, as Obsidian shows it" },
  { value: "left", label: "Left", title: "Float left: the text wraps on its right" },
  { value: "center", label: "Centre", title: "Centred in the column" },
  { value: "right", label: "Right", title: "Float right: the text wraps on its left" },
];

/** The shapes offered, as two rows (Original goes first in the top one). Every one is a crop preset. */
const SHAPE_ROWS = [["1:1", "16:9"], ["3:2", "4:3", "3:4", "2:3"]] as const;

const CAPTION_CHOICES: Choice<string>[] = [
  { value: "lightbox", label: "Lightbox only", title: "The caption shows only in the lightbox" },
  { value: "under", label: "Underneath", title: "The caption shows under the picture in the note" },
  { value: "overlay", label: "Overlaid", title: "The caption shows on the picture's bottom edge in the note" },
];

let panelIds = 0;

/** Draw the panel into `parent`. */
export function picturePanel(parent: HTMLElement, o: PicturePanelOptions): HTMLElement {
  const panel = parent.createDiv({ cls: "patchwork-picture-panel" });
  const id = ++panelIds;
  const section = (name: string, key: string) => {
    const s = panel.createDiv({ cls: "patchwork-picture-section" });
    const label = s.createDiv({ cls: "patchwork-picture-label", text: name });
    label.id = `patchwork-picture-${key}-${id}`;
    return { s, labelId: label.id };
  };

  // Caption: saved when you press Enter or leave the field; Escape puts back what was there.
  {
    const { s, labelId } = section("Caption", "caption");
    const cap = s.createEl("input", { type: "text", cls: "patchwork-caption", placeholder: "Shown in the lightbox" });
    cap.setAttribute("aria-labelledby", labelId);
    cap.value = o.state.caption;
    const save = () => {
      const next = cap.value.trim();
      if (next !== o.state.caption) o.change({ kind: "caption", value: next || null });
    };
    cap.addEventListener("change", save);
    cap.addEventListener("keydown", (e) => {
      if (e.key === "Tab") return;
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); save(); }
      if (e.key === "Escape") { e.preventDefault(); cap.value = o.state.caption; }
    });
  }

  // Where the caption shows. It is the caption's own choice, so it is off until there is a caption.
  {
    const has = o.state.caption.trim() !== "";
    const { s, labelId } = section("Show caption", "captions");
    s.toggleClass("is-disabled", !has);
    const row = choiceButtons(s, {
      label: "Show caption", labelledBy: labelId, key: "captions", value: o.state.captionShow,
      choices: CAPTION_CHOICES.map((c) => ({ ...c, title: has ? c.title : "Write a caption first" })),
      onPick: (v) => o.change({ kind: "captionShow", value: v as CaptionShow }),
    });
    row.addClass("patchwork-segmented");
    if (!has) row.querySelectorAll("button").forEach((b) => { b.disabled = true; });
  }

  {
    const { s, labelId } = section("Alignment", "align");
    choiceButtons(s, {
      label: "Alignment", labelledBy: labelId, key: "align", choices: ALIGN_CHOICES, value: o.state.align ?? "none",
      onPick: (v) => o.change({ kind: "align", value: v === "none" ? null : (v as Align) }),
    }).addClass("patchwork-segmented");
  }

  // Width belongs to a float. It is always shown, so the panel keeps its place, but only a floated picture
  // can use it: a centred or plain picture keeps Obsidian's own size (`|300`).
  {
    const floated = o.state.width !== null;
    const { s, labelId } = section("Width", "width");
    s.toggleClass("is-disabled", !floated);
    const row = choiceButtons(s, {
      label: "Width", labelledBy: labelId, key: "width", value: floated ? String(o.state.width) : "",
      choices: widthChoices(o.state.width).map((w) => ({
        value: String(w), label: `${w}%`,
        title: floated ? `${w}% of the column${w === o.defaultWidth ? " (the default)" : ""}` : "Float the picture left or right to set its width",
      })),
      onPick: (v) => o.change({ kind: "width", value: Number(v) }),
    });
    row.addClass("patchwork-segmented");
    if (!floated) row.querySelectorAll("button").forEach((b) => { b.disabled = true; });
  }

  {
    const { s, labelId } = section("Shape", "shape");
    // Two rows: the picture's own shape, square and wide on top; the other common shapes below.
    const title = (v: string) => `Crop to ${v}. The lightbox still shows all of it.`;
    const rows: Choice<string>[][] = [
      [{ value: "", label: "Original", title: "The picture's own shape" }, ...SHAPE_ROWS[0].map((v) => ({ value: v, label: v, title: title(v) }))],
      SHAPE_ROWS[1].map((v) => ({ value: v, label: v, title: title(v) })),
    ];
    if (o.state.customShape) rows[1].push({ value: o.state.shape, label: o.state.shape, title: "A shape written by hand" });
    const stack = s.createDiv({ cls: "patchwork-picture-shapes" });
    for (const choices of rows) {
      choiceButtons(stack, {
        label: "Shape", labelledBy: labelId, key: "shape", choices, value: o.state.shape,
        onPick: (v) => o.change({ kind: "shape", value: v || null }),
      }).addClass("patchwork-segmented");
    }
  }

  {
    const s = panel.createDiv({ cls: "patchwork-picture-section" });
    const btn = s.createEl("button", { text: "Replace…", cls: "patchwork-picture-replace" });
    btn.type = "button";
    btn.title = "Pick an image from your computer or phone to show here instead. Its place, alignment and shape stay.";
    btn.addEventListener("click", o.replace);
  }
  return panel;
}
