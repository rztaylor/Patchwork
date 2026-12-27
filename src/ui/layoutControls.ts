// The editor dialog's layout column for a collage: the layout strip, the height slider and "Fit to
// pictures" under it, and where captions show. A gallery only gets a hint: its rows arrange themselves.
import { setIcon } from "obsidian";
import { focusKey } from "../core/focusKey";
import { fitLayoutShape, useLayoutShape, withChoice, withOverride, withTemplateId } from "../core/layoutEdit";
import { SETTING_RANGES } from "../core/settings";
import { bestAspect, layoutChoice, layoutFit, parseAspect, scaledAspect, type Template } from "../core/templates";
import { choiceField, COLLAGE_CAPTION_CHOICES } from "./choiceField";
import { MIN_IMAGES } from "../core/arrange";
import type { PanelContext } from "./panelContext";
import type { Block } from "./panelSource";
import { settingSlider } from "./settingSlider";
import { renderTemplateGrid } from "./templatePicker";

/** Draw the layout controls into `side`. `previewGrid` finds the collage preview's grid on screen. */
export function layoutControls(side: HTMLElement, ctx: PanelContext, b: Block, previewGrid: () => HTMLElement | null): void {
  if (b.kind === "gallery") {
    // A new gallery has nothing to say about layout.
    if (ctx.isDraft) return;
    side.createEl("h4", { text: "Layout" });
    side.createDiv({ cls: "patchwork-panel-hint", text: "Galleries arrange themselves. Convert to a collage to choose a layout." });
    return;
  }
  const pool = ctx.templates.filter((t) => t.count === b.spans.length);
  if (b.spans.length < MIN_IMAGES) {
    side.createEl("h4", { text: "Layout" });
    side.createDiv({ cls: "patchwork-panel-hint", text: `Add at least ${MIN_IMAGES} images to choose a layout.` });
  } else if (pool.length) {
    side.createEl("h4", { text: "Layout" });
    const strip = side.createDiv();
    const chosen = layoutChoice(b.templateId, pool);
    renderTemplateGrid(strip, pool, { selectedId: chosen, showAuto: true, onPick: (id) => ctx.edit((t) => withTemplateId(t, id)) });
    shapeControls(side, ctx, b, chosen ? pool.find((t) => t.id === chosen)! : null, previewGrid);
  }
  if (b.spans.length) captionControls(side, ctx, b);
}

/** Where this collage's captions show: its own choice (`pw:captions`, as the gear popover sets) or the default. */
function captionControls(parent: HTMLElement, ctx: PanelContext, b: Block): void {
  const own = b.overrides.captions;
  choiceField(parent, {
    label: "Captions", choices: COLLAGE_CAPTION_CHOICES, value: own ?? ctx.getSettings().collageCaptions, key: "captions",
    overridden: own !== undefined,
    onPick: (v) => ctx.edit((t) => withChoice(t, "captions", v)),
    onReset: () => ctx.edit((t) => withChoice(t, "captions", null)),
  });
}

/**
 * Under the layout strip: the collage's height (the same `pw:height` the gear popover sets) and, for a
 * layout picked by hand, "Fit to pictures", which gives it the shape Auto would choose for it.
 */
function shapeControls(parent: HTMLElement, ctx: PanelContext, b: Block, chosen: Template | null, previewGrid: () => HTMLElement | null): void {
  const defaultHeight = ctx.getSettings().collageHeight;
  const own = b.overrides.height;
  const g = ctx.geometry(b);
  const base = g.baseAspect;
  // While dragging only the preview changes; letting go writes the note (one undo step).
  const preview = (v: number) => {
    const grid = previewGrid();
    if (!grid || !base) return;
    const shape = String(scaledAspect(base, v));
    grid.style.aspectRatio = shape;
    grid.style.setProperty("--patchwork-shape", shape);
  };
  settingSlider(parent, {
    label: "Height", range: SETTING_RANGES.collageHeight, value: own ?? defaultHeight,
    key: "height", overridden: own !== undefined, ariaLabel: "Collage height",
    onInput: preview,
    onChange: (v) => ctx.edit((t) => withOverride(t, "height", v)),
    onReset: () => ctx.edit((t) => withOverride(t, "height", null)),
  });
  if (!chosen || !base) return;
  // Fit sets the layout's shape; Height then scales whatever shape it has, as it does for Auto.
  const fit = bestAspect(g.imageAspects, chosen).aspect;
  const kept = b.overrides.aspect;
  const state = layoutFit(kept, parseAspect(chosen.aspect) ?? base, fit);
  const row = parent.createDiv({ cls: "patchwork-fit-row" });
  // Each of these buttons goes once it is used: named as Height's, they hand focus to its slider.
  if (state === "fitted") {
    const status = row.createSpan({ cls: "patchwork-fit-state" });
    setIcon(status.createSpan({ cls: "patchwork-fit-icon" }), "check");
    status.createSpan({ text: "Fitted to pictures" });
    status.title = "This layout has the shape that crops these pictures least. Height adjusts from this shape.";
  } else {
    const btn = row.createEl("button", { cls: "patchwork-fit-btn" });
    setIcon(btn.createSpan({ cls: "patchwork-fit-icon" }), "scan");
    btn.createSpan({ text: "Fit to pictures" });
    btn.dataset.key = focusKey("height", "fit");
    btn.disabled = state === "best";
    btn.title = state === "best"
      ? "This layout's own shape already crops these pictures least"
      : "Give this layout the shape that crops these pictures least (height goes back to 1)";
    btn.addEventListener("click", () => ctx.edit((t) => fitLayoutShape(t, fit, defaultHeight)));
  }
  if (kept !== undefined) {
    const back = row.createEl("button", { cls: "patchwork-fit-undo", text: "Use layout's shape" });
    back.dataset.key = focusKey("height", "shape");
    back.title = "Go back to the shape this layout was designed with (height stays as it is)";
    back.addEventListener("click", () => ctx.edit(useLayoutShape));
  }
}
