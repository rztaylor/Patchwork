// The Picture dialog: edits one single picture in the note. The picture is shown whole on the left; with
// a shape chosen, a frame marks the part the page shows, and dragging on the picture (or the arrow keys)
// moves the focus point that frame keeps in view. The picture panel on the right holds its caption,
// alignment, width, shape and Replace. Every change is written to the embed at once, as one undo step,
// so Undo and Redo here are the note's own, and Done or closing just leaves the note as it is. The
// overlay, title row and shared keys come from dialogShell.ts.
import { type App, Notice } from "obsidian";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import { changePicture, cropFrame, focusAt, pictureState, type PictureChange, type PictureState } from "../core/picture";
import { focusReadout, focusWhere, nudgeFocus, type Point } from "../core/focus";
import type { PatchworkSettings } from "../core/settings";
import { DialogShell, NOTE_LEFT, pictureIcon } from "./dialogShell";
import { redrawKeepingFocus } from "./focusTrap";
import { picturePanel } from "./picturePanel";
import { PictureSource } from "./pictureSource";
import { markInverted } from "../obsidian";
import { nextFrame, pointerLeft } from "../dom";
import { targetFile } from "../core/embed";

export class PictureDialog {
  private shell: DialogShell;
  private el: HTMLElement;
  private panelHost: HTMLElement;
  private stage: HTMLElement;
  private picture: HTMLElement;
  private img: HTMLImageElement;
  private frame: HTMLElement;
  private dot: HTMLElement;
  private hint: HTMLElement;
  private fileInput: HTMLInputElement;
  private fileEl: HTMLElement;
  private shownSrc: string | null = null;
  private state: PictureState | null = null;
  /** The focus point shown while dragging or nudging, before it is written (the shell's pending save). */
  private pending: Point | null = null;
  /** The pointer dragging the focus point, while one is. */
  private dragPointer: number | null = null;
  /** Cancels the redraw asked for, while one is. */
  private cancelRedraw: (() => void) | null = null;
  private closed = false;

  constructor(readonly source: PictureSource, private getSettings: () => PatchworkSettings, private onClosed: () => void) {
    this.shell = new DialogShell({
      page: source.page, cover: source.cover, cls: "patchwork-picture-dialog", nameId: "patchwork-picture-dialog",
      onOutside: () => this.close(),
      onEscape: () => this.close(),
      history: (kind) => { this.endDrag(); this.source.history(kind); },
      onResize: () => this.showFrame(),
      // A redraw asked for in the window left may never come.
      onMoved: () => { this.endDrag(); this.cancelRedraw?.(); this.cancelRedraw = null; this.render(); },
    });
    this.el = this.shell.el;

    // Built once: a redraw that replaced it would take the focus from Undo or Redo just pressed.
    const { head, count } = this.shell.head({ icon: { draw: pictureIcon, cls: "is-picture" }, title: "Picture", count: "", close: () => this.close() });
    this.el.append(head);
    this.fileEl = count!;
    const main = this.el.createDiv({ cls: "patchwork-panel-main patchwork-picture-main" });
    this.stage = main.createDiv({ cls: "patchwork-picture-stage" });
    this.picture = this.stage.createDiv({ cls: "patchwork-picture-view" });
    this.picture.tabIndex = 0;
    this.img = this.picture.createEl("img");
    this.img.draggable = false;
    this.img.alt = "";
    this.img.addEventListener("load", () => this.showFrame());
    this.frame = this.picture.createDiv({ cls: "patchwork-picture-frame" });
    for (const corner of ["tl", "tr", "bl", "br"]) this.frame.createDiv({ cls: `patchwork-picture-corner is-${corner}` });
    this.dot = this.picture.createDiv({ cls: "patchwork-picture-dot" });
    this.panelHost = main.createDiv({ cls: "patchwork-picture-side" });
    const footer = this.el.createDiv({ cls: "patchwork-panel-footer" });
    // What to do with the picture, and where the focus point is: in the footer, so the picture gets the room.
    this.hint = footer.createDiv({ cls: "patchwork-panel-hint patchwork-picture-hint" });
    const done = footer.createEl("button", { text: "Done", cls: "mod-cta" });
    done.addEventListener("click", () => this.close());

    this.fileInput = this.shell.fileInput(false, ([file]) => { if (file) void this.replaceWith(file); });
    this.el.append(this.fileInput);

    this.wirePicture();
    source.beforeLeaving(() => this.close());
    this.shell.show([this.picture]);
    this.render();
    this.el.focus({ preventScroll: true });
  }

  isFor(view: EditorView): boolean { return this.source.view === view; }
  isClosed(): boolean { return this.closed; }

  onUpdate(u: ViewUpdate): void {
    if (u.view !== this.source.view) return;
    this.source.onUpdate(u);
    if (u.docChanged) this.cancelRedraw ??= nextFrame(this.el, () => { this.cancelRedraw = null; this.closeIfLeft(); this.render(); });
  }

  closeIfLeft(): void { if (!this.closed && !this.source.stillShown()) this.close(); }

  close(): void {
    if (this.closed) return;
    this.shell.saveWaiting();
    this.closed = true;
    this.cancelRedraw?.();
    this.shell.close();
    this.source.dispose();
    this.onClosed();
  }

  /** Obsidian is about to quit, and will save the note as it is then. */
  beforeQuit(): void { if (!this.source.changedElsewhere()) this.shell.saveWaiting(); }

  private change(c: PictureChange): void {
    this.shell.pending.flush(); // a waiting focus point is its own undo step, before this one
    if (!this.source.sameNote()) { new Notice(NOTE_LEFT); return; }
    const width = this.getSettings().floatWidth;
    this.source.edit((embed) => changePicture(embed, c, width));
  }

  /** Show the focus point at `p` before it is written: once the key presses stop (`set`), or the drag ends (`hold`). */
  private moveFocus(p: Point, save: "set" | "hold"): void {
    this.pending = p;
    this.shell.pending[save](this.saveFocus);
    this.showFrame();
  }

  /**
   * End a drag under way and write where it got to: when the pointer lets go, and before Undo, Redo and
   * Replace, so moving on after them does not write a new position over what they did.
   */
  private endDrag(): void {
    const pointer = this.dragPointer;
    if (pointer === null) return;
    this.dragPointer = null;
    this.picture.removeClass("is-dragging");
    if (this.picture.hasPointerCapture(pointer)) this.picture.releasePointerCapture(pointer);
    this.shell.pending.flush();
  }

  /** Write the focus point shown: what the shell's pending save does when its time comes. */
  private saveFocus = (): void => {
    const p = this.pending;
    this.pending = null;
    if (p) this.change({ kind: "focus", value: p });
  };

  private async replaceWith(file: File): Promise<void> {
    const embeds = await this.source.takeFiles([file], () =>
      !this.source.stillShown() ? "The image was not added: its note was closed." : this.closed ? "The image was not added: the Picture dialog was closed." : null);
    if (!embeds?.length || this.closed) return;
    this.endDrag();
    this.change({ kind: "replace", embed: embeds[0] });
  }

  // --- drawing ----------------------------------------------------------------------------

  private render(): void {
    if (this.closed) return;
    const at = this.source.read();
    const state = at ? pictureState(at.span.text, this.getSettings().floatWidth) : null;
    if (!at || !state) { new Notice("The picture is no longer in the note."); this.close(); return; }
    this.state = state;
    const name = targetFile(state.target).split("/").pop() ?? state.target;
    this.shell.setName(`Picture ${name}`);
    this.fileEl.setText(name);

    const src = this.source.imageSrc(at.span);
    if (src !== this.shownSrc) {
      this.shownSrc = src;
      if (src) this.img.src = src; else this.img.removeAttribute("src");
    }
    markInverted(this.img, state.target);
    this.picture.toggleClass("is-missing", !src);
    this.showFrame();

    redrawKeepingFocus(this.panelHost, this.el, () => {
      this.panelHost.empty();
      picturePanel(this.panelHost, {
        state, defaultWidth: this.getSettings().floatWidth,
        change: (c) => this.change(c),
        replace: () => this.fileInput.click(),
      });
    });
  }

  /** Show the crop frame and focus point for the current shape, or the hint when there is none. */
  private showFrame(): void {
    const s = this.state;
    if (!s) return;
    const ia = this.img.naturalWidth && this.img.naturalHeight ? this.img.naturalWidth / this.img.naturalHeight : NaN;
    const cropped = s.shapeAspect !== undefined && Number.isFinite(ia);
    this.picture.toggleClass("is-cropped", cropped);
    this.picture.setAttribute("role", cropped ? "slider" : "img");
    if (!s.shapeAspect) {
      this.picture.setAttribute("aria-label", "The whole picture");
      this.hint.setText("Pick a shape to crop the picture. Then drag on it to choose what stays in view.");
      return;
    }
    if (!cropped) return;
    const focus = this.pending ?? s.focus;
    const f = cropFrame(focus, ia, s.shapeAspect);
    Object.assign(this.frame.style, { left: `${f.left}%`, top: `${f.top}%`, width: `${f.width}%`, height: `${f.height}%` });
    Object.assign(this.dot.style, { left: `${focus.x}%`, top: `${focus.y}%` });
    const where = focusWhere(focus);
    this.picture.setAttribute("aria-label", "Focus point");
    this.picture.setAttribute("aria-valuetext", where);
    this.hint.setText(f.width >= 100 && f.height >= 100
      ? "The shape matches the picture, so all of it shows."
      : `Drag on the picture, or use the arrow keys, to choose what stays in view. ${focusReadout(focus)}.`);
  }

  /** Dragging on the picture, or the arrow keys on it, move the focus point. */
  private wirePicture(): void {
    const at = (e: PointerEvent): Point => {
      const r = this.img.getBoundingClientRect();
      return focusAt(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
    };
    this.picture.addEventListener("pointerdown", (e) => {
      if (!this.picture.hasClass("is-cropped") || e.button !== 0) return;
      e.preventDefault();
      this.dragPointer = e.pointerId;
      this.picture.setPointerCapture(e.pointerId);
      // No tooltip while choosing the focus point: it would stay up until the release.
      pointerLeft(this.picture);
      this.picture.addClass("is-dragging");
      this.picture.focus({ preventScroll: true });
      this.moveFocus(at(e), "hold");
    });
    this.picture.addEventListener("pointermove", (e) => {
      if (this.dragPointer !== null) this.moveFocus(at(e), "hold");
    });
    const end = () => this.endDrag();
    this.picture.addEventListener("pointerup", end);
    this.picture.addEventListener("pointercancel", end);
    this.picture.addEventListener("keydown", (e) => {
      if (!this.picture.hasClass("is-cropped") || !this.state) return;
      const next = nudgeFocus(this.pending ?? this.state.focus, e.key, e.shiftKey);
      if (!next) return;
      e.preventDefault();
      e.stopPropagation();
      this.moveFocus(next, "set");
    });
  }
}

/** Owns the one open Picture dialog. */
export class PictureDialogController {
  private dialog: PictureDialog | null = null;
  constructor(private app: App, private getSettings: () => PatchworkSettings) {}

  /** Open the dialog on the picture whose embed starts at `pos`. None is open: Dialogs closes them first. */
  open(view: EditorView, pos: number): void {
    // It can close itself while opening (no picture there); a closed dialog is not kept.
    const dialog = new PictureDialog(new PictureSource(this.app, view, pos, this.getSettings), this.getSettings, () => {
      if (this.dialog && this.dialog.isClosed()) this.dialog = null;
    });
    if (!dialog.isClosed()) this.dialog = dialog;
  }

  onUpdate(u: ViewUpdate): void { this.dialog?.onUpdate(u); }
  closeIfLeft(): void { this.dialog?.closeIfLeft(); }
  beforeQuit(): void { this.dialog?.beforeQuit(); }
  close(): void { this.dialog?.close(); }
}
