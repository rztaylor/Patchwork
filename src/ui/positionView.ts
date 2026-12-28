// The editor dialog's Position view: drag the picture inside a frame the shape of its slot, or nudge
// it with the arrow keys, to choose what stays visible. The result is stored as the focal point (the
// picture point at the frame's centre), so it still works if the template, the image count or the
// window changes. One drag is one undo step; a run of key presses is saved a moment after the last,
// through the dialog's pending save, so Undo, Redo and leaving write it first.
import { dragPosition, focusReadout, focusToPosition, focusToWrite, formatFocus, nudgePosition, overflowPx, positionToFocus, type Point } from "../core/focus";
import { setParamOnEmbed } from "../core/embedEdit";
import { LEAVE } from "./dialogShell";
import { describeFocus } from "./focusSlider";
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
}

/** The view's head, main area and footer, and the frame to focus once they are shown. */
export function positionView(ctx: PanelContext, o: PositionOptions): { nodes: HTMLElement[]; focus: HTMLElement } {
  const i = o.index;
  // Where a move by the arrow keys, or a drag under way, waits to be written.
  const { pending } = ctx;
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
  // Named through a hidden label: Obsidian would show an aria-label as a tooltip over the picture.
  const name = frame.createSpan({ cls: "patchwork-sr-only", text: "Focus point", attr: { id: "patchwork-position-name" } });
  frame.setAttribute("aria-labelledby", name.id);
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
    const f = Number.isFinite(a) ? positionToFocus(pos, a, ca) : null;
    describeFocus(frame, f);
    if (!f) { readout.setText(""); return; }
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
  else describeFocus(frame, null);
  img.addEventListener("load", init);

  const overflow = (): Point => overflowPx(ia(), ca, frame.clientWidth, frame.clientHeight);
  const commit = () => {
    const a = ia();
    // Not moved, or moved back: a focus point past what the crop can show is kept as it was written.
    if (!Number.isFinite(a) || !drawn || (pos.x === drawn.x && pos.y === drawn.y)) return;
    const value = focusToWrite(positionToFocus(pos, a, ca), current);
    if (value !== undefined) ctx.editPicture(i, (t, at) => setParamOnEmbed(t, at, "focus", value));
  };

  // Dragging
  let start: { x: number; y: number; p: Point } | null = null;
  frame.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !drawn) return;
    frame.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, p: { ...pos } };
    pending.hold(commit);
    frame.classList.add("is-dragging");
  });
  frame.addEventListener("pointermove", (e) => {
    if (!start) return;
    const ov = overflow();
    pending.hold(commit);
    pos = { x: dragPosition(start.p.x, e.clientX - start.x, ov.x), y: dragPosition(start.p.y, e.clientY - start.y, ov.y) };
    show();
  });
  const end = (e: PointerEvent) => {
    if (!start) return;
    start = null;
    frame.classList.remove("is-dragging");
    if (frame.hasPointerCapture(e.pointerId)) frame.releasePointerCapture(e.pointerId);
    pending.flush();
  };
  frame.addEventListener("pointerup", end);
  frame.addEventListener("pointercancel", end);

  // Arrow keys move the focus point; the result is saved a moment after the last key press. While the
  // pointer drags the picture they do nothing: their save would write the drag before it has ended.
  frame.addEventListener("keydown", (e) => {
    const next = nudgePosition(pos, e.key, e.shiftKey, ia(), ca);
    if (!next) return;
    // An arrow key is the frame's even when nothing can move: Alt+arrow would reach the dialog, which moves the image in the block.
    e.preventDefault(); e.stopPropagation();
    if (start || !drawn || (next.x === pos.x && next.y === pos.y)) return;
    pos = next;
    show();
    pending.set(commit);
  });
  const reset = () => {
    pending.cancel();
    if (current) ctx.editPicture(i, (t, at) => setParamOnEmbed(t, at, "focus", null)); else { pos = { x: 50, y: 50 }; show(); }
  };
  frame.addEventListener("dblclick", reset);

  const footer = createDiv();
  footer.className = "patchwork-panel-footer";
  const actions = footer.createDiv({ cls: "patchwork-panel-actions" });
  const resetBtn = actions.createEl("button", { text: "Reset to centre" });
  resetBtn.disabled = !current;
  resetBtn.addEventListener("click", reset);
  footer.createDiv({ cls: "patchwork-spacer" });
  const done = footer.createEl("button", { text: "Done", cls: `mod-cta ${LEAVE}` });
  done.addEventListener("click", o.leave);

  return { nodes: [head, main, footer], focus: frame };
}
