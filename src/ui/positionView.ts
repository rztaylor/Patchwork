// The editor dialog's Position view: drag the picture inside a frame the shape of its slot, or nudge
// it with the arrow keys, to choose what stays visible. The result is stored as the focal point (the
// picture point at the frame's centre), so it still works if the template, the image count or the
// window changes. One drag is one undo step; a run of key presses is saved a moment after the last,
// through the dialog's pending save, so Undo, Redo and leaving write it first.
import { dragPosition, focusReadout, focusToPosition, focusToWrite, formatFocus, nudgePosition, overflowPx, positionToFocus, type Point } from "../core/focus";
import type { PendingSave } from "../core/pendingSave";
import { setParamOnEmbed } from "../core/embedEdit";
import type { PanelContext } from "./panelContext";
import { markInverted } from "../obsidian";
import type { Block } from "./panelSource";

export interface PositionOptions {
  block: Block;
  /** The image being positioned. */
  index: number;
  /** Shape (width / height) of the image's slot. */
  cellAspect: number;
  /** Back to the dialog's main view. */
  leave: () => void;
  /** The dialog's pending save: where a move by the arrow keys, or a drag under way, waits to be written. */
  pending: PendingSave;
}

/** The view's head, main area and footer, and the frame to focus once they are shown. */
export function positionView(ctx: PanelContext, o: PositionOptions): { nodes: HTMLElement[]; focus: HTMLElement } {
  const i = o.index;
  const span = o.block.spans[i];
  const src = ctx.source.imageSrc(span);
  const ca = o.cellAspect;

  const head = ctx.head({ back: o.leave, title: `Position image ${i + 1}`, close: () => ctx.requestClose() });

  const main = createDiv();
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
  markInverted(img, span.embed.target);
  frame.createDiv({ cls: "patchwork-focus-grid" });
  const readout = main.createDiv({ cls: "patchwork-panel-hint patchwork-focus-readout" });

  const current: Point | undefined = span.embed.params.focus;
  let pos: Point = { x: 50, y: 50 };
  /** Where the picture stood when it was drawn; null until its shape is known, and nothing moves before then. */
  let drawn: Point | null = null;
  const ia = () => img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : ctx.aspects.get(span.embed.target) ?? NaN;
  const show = () => {
    img.style.objectPosition = `${pos.x}% ${pos.y}%`;
    const a = ia();
    if (!Number.isFinite(a)) { readout.setText(""); return; }
    const f = positionToFocus(pos, a, ca);
    readout.setText(focusReadout(f) + (formatFocus(f) === "50,50" ? " (centred)" : ""));
  };
  const init = () => {
    const a = ia();
    if (Number.isFinite(a)) ctx.aspects.set(span.embed.target, a);
    pos = current && Number.isFinite(a) ? focusToPosition(current, a, ca) : { x: 50, y: 50 };
    drawn = Number.isFinite(a) ? pos : null;
    show();
  };
  if (img.complete && img.naturalWidth) init();
  img.addEventListener("load", init);

  const overflow = (): Point => overflowPx(ia(), ca, frame.clientWidth, frame.clientHeight);
  const commit = () => {
    const a = ia();
    // Not moved, or moved back: a focus point past what the crop can show is kept as it was written.
    if (!Number.isFinite(a) || !drawn || (pos.x === drawn.x && pos.y === drawn.y)) return;
    const value = focusToWrite(positionToFocus(pos, a, ca), current);
    if (value !== undefined) ctx.edit((t) => setParamOnEmbed(t, i, "focus", value));
  };

  // Dragging
  let start: { x: number; y: number; p: Point } | null = null;
  frame.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !drawn) return;
    frame.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, p: { ...pos } };
    o.pending.hold(commit);
    frame.classList.add("is-dragging");
  });
  frame.addEventListener("pointermove", (e) => {
    if (!start) return;
    const ov = overflow();
    o.pending.hold(commit);
    pos = { x: dragPosition(start.p.x, e.clientX - start.x, ov.x), y: dragPosition(start.p.y, e.clientY - start.y, ov.y) };
    show();
  });
  const end = (e: PointerEvent) => {
    if (!start) return;
    start = null;
    frame.classList.remove("is-dragging");
    if (frame.hasPointerCapture(e.pointerId)) frame.releasePointerCapture(e.pointerId);
    o.pending.flush();
  };
  frame.addEventListener("pointerup", end);
  frame.addEventListener("pointercancel", end);

  // Arrow keys move the focus point; the result is saved a moment after the last key press.
  frame.addEventListener("keydown", (e) => {
    const next = nudgePosition(pos, e.key, e.shiftKey, ia(), ca);
    if (!next) return;
    // An arrow key is the frame's even when nothing can move: Alt+arrow would reach the dialog, which moves the image in the block.
    e.preventDefault(); e.stopPropagation();
    if (!drawn || (next.x === pos.x && next.y === pos.y)) return;
    pos = next;
    show();
    o.pending.set(commit);
  });
  // A view that is redrawn or left never writes afterwards; the dialog flushes first where it should.
  ctx.addCleanup(() => o.pending.cancel());

  const reset = () => {
    o.pending.cancel();
    if (current) ctx.edit((t) => setParamOnEmbed(t, i, "focus", null)); else { pos = { x: 50, y: 50 }; show(); }
  };
  frame.addEventListener("dblclick", reset);

  const footer = createDiv();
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
