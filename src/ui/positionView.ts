// The editor dialog's Position view: drag the picture inside a frame the shape of its slot, or nudge
// it with the arrow keys, to choose what stays visible. The result is stored as the focal point (the
// picture point at the frame's centre), so it still works if the template, the image count or the
// window changes. One drag is one undo step; a run of key presses is saved a moment after the last.
import { dragPosition, focusToPosition, formatFocus, positionToFocus, type Point } from "../core/focus";
import { setParamOnEmbed } from "../core/edit";
import { iconButton, type PanelContext } from "./panelContext";
import type { Block } from "./panelSource";

export interface PositionOptions {
  block: Block;
  /** The image being positioned. */
  index: number;
  /** Shape (width / height) of the image's slot. */
  cellAspect: number;
  /** Back to the dialog's main view. */
  leave(): void;
  /** Hands the dialog a save still waiting after a key press (null once written), so leaving writes it. */
  setFlush(fn: (() => void) | null): void;
}

/** The view's head, main area and footer, and the frame to focus once they are shown. */
export function positionView(ctx: PanelContext, o: PositionOptions): { nodes: HTMLElement[]; focus: HTMLElement } {
  const doc = ctx.source.doc;
  const i = o.index;
  const span = o.block.spans[i];
  const src = ctx.source.imageSrc(span);
  const ca = o.cellAspect;

  const head = doc.createElement("div");
  head.className = "patchwork-panel-head";
  iconButton(head, "arrow-left", "Back", o.leave);
  head.createDiv({ cls: "patchwork-panel-title", text: `Position image ${i + 1}` });
  iconButton(head, "undo-2", "Undo", () => ctx.history("undo"));
  iconButton(head, "redo-2", "Redo", () => ctx.history("redo"));
  iconButton(head, "x", "Close", () => ctx.requestClose());

  const main = doc.createElement("div");
  main.className = "patchwork-panel-main";
  main.createDiv({ cls: "patchwork-panel-hint", text: "Drag the picture, or use the arrow keys, to choose which part stays visible when it is cropped. The same part stays in view if you change the layout." });
  const frame = main.createDiv({ cls: "patchwork-focus-frame" });
  frame.style.aspectRatio = String(ca);
  frame.style.setProperty("--patchwork-frame-aspect", String(ca));
  frame.tabIndex = 0;
  const img = frame.createEl("img");
  img.draggable = false;
  img.alt = "";
  if (src) img.src = src;
  frame.createDiv({ cls: "patchwork-focus-grid" });
  const readout = main.createDiv({ cls: "patchwork-panel-hint patchwork-focus-readout" });

  const current: Point | undefined = span.embed.params.focus;
  let pos: Point = { x: 50, y: 50 };
  const ia = () => img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : ctx.aspects.get(span.embed.target) ?? NaN;
  const show = () => {
    img.style.objectPosition = `${pos.x}% ${pos.y}%`;
    const a = ia();
    if (!Number.isFinite(a)) { readout.setText(""); return; }
    const f = positionToFocus(pos, a, ca);
    readout.setText(`Focus point: ${Math.round(f.x)}% across, ${Math.round(f.y)}% down` + (current ? "" : " (centred)"));
  };
  const init = () => {
    const a = ia();
    if (Number.isFinite(a)) ctx.aspects.set(span.embed.target, a);
    pos = current && Number.isFinite(a) ? focusToPosition(current, a, ca) : { x: 50, y: 50 };
    show();
  };
  if (img.complete && img.naturalWidth) init();
  img.addEventListener("load", init);

  const overflow = (): Point => {
    const a = ia();
    const fw = frame.clientWidth, fh = frame.clientHeight;
    if (!Number.isFinite(a) || !fw || !fh) return { x: 0, y: 0 };
    if (a > ca) return { x: fh * a - fw, y: 0 };
    return { x: 0, y: fw / a - fh };
  };
  const commit = () => {
    const a = ia();
    if (!Number.isFinite(a)) return;
    const next = formatFocus(positionToFocus(pos, a, ca));
    const had = current ? formatFocus(current) : "50,50";
    if (next === had) return;
    ctx.edit((t) => setParamOnEmbed(t, i, "focus", next === "50,50" ? null : next));
  };

  // Dragging
  let start: { x: number; y: number; p: Point } | null = null;
  frame.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    frame.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, p: { ...pos } };
    frame.classList.add("is-dragging");
  });
  frame.addEventListener("pointermove", (e) => {
    if (!start) return;
    const ov = overflow();
    pos = { x: dragPosition(start.p.x, e.clientX - start.x, ov.x), y: dragPosition(start.p.y, e.clientY - start.y, ov.y) };
    show();
  });
  const end = (e: PointerEvent) => {
    if (!start) return;
    start = null;
    frame.classList.remove("is-dragging");
    if (frame.hasPointerCapture(e.pointerId)) frame.releasePointerCapture(e.pointerId);
    commit();
  };
  frame.addEventListener("pointerup", end);
  frame.addEventListener("pointercancel", end);

  // Arrow keys nudge the picture; the result is saved a moment after the last key press.
  let timer = 0;
  frame.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 8 : 2;
    const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
    const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
    if (!dx && !dy) return;
    e.preventDefault(); e.stopPropagation();
    const ov = overflow();
    pos = { x: ov.x > 0 ? Math.min(100, Math.max(0, pos.x + dx)) : pos.x, y: ov.y > 0 ? Math.min(100, Math.max(0, pos.y + dy)) : pos.y };
    show();
    window.clearTimeout(timer);
    const save = () => { window.clearTimeout(timer); o.setFlush(null); commit(); };
    o.setFlush(save);
    timer = window.setTimeout(save, 350);
  });
  ctx.addCleanup(() => { window.clearTimeout(timer); o.setFlush(null); });

  const reset = () => { if (current) ctx.edit((t) => setParamOnEmbed(t, i, "focus", null)); else { pos = { x: 50, y: 50 }; show(); } };
  frame.addEventListener("dblclick", reset);

  const footer = doc.createElement("div");
  footer.className = "patchwork-panel-footer";
  const actions = footer.createDiv({ cls: "patchwork-panel-actions" });
  const resetBtn = actions.createEl("button", { text: "Reset to centre" });
  resetBtn.disabled = !current;
  resetBtn.addEventListener("click", reset);
  footer.createDiv({ cls: "patchwork-spacer" });
  const done = footer.createEl("button", { text: "Done", cls: "mod-cta" });
  done.addEventListener("click", o.leave);

  return { nodes: [head, main, footer], focus: frame };
}
