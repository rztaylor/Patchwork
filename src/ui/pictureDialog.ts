// The Picture dialog: edits one single picture in the note. The picture is shown whole on the left; with
// a shape chosen, a frame marks the part the page shows, and dragging on the picture (or the arrow keys)
// moves the focus point that frame keeps in view. The picture panel on the right holds its caption,
// alignment, width, shape and Replace. Every change is written to the embed at once, as one undo step,
// so Undo and Redo here are the note's own, and Done or closing just leaves the note as it is.
import { type App, Notice, setIcon } from "obsidian";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import { changePicture, cropFrame, focusAt, pictureState, type PictureChange, type PictureState } from "../core/picture";
import type { Point } from "../core/focus";
import type { PatchworkSettings } from "../core/settings";
import { moveTab, tabStops } from "./focusTrap";
import { iconButton } from "./panelContext";
import { picturePanel } from "./picturePanel";
import { PictureSource } from "./pictureSource";

let dialogCount = 0;
const NUDGE_SAVE_MS = 400;

export class PictureDialog {
  private overlay: HTMLElement;
  private el: HTMLElement;
  private head: HTMLElement;
  private panelHost: HTMLElement;
  private stage: HTMLElement;
  private picture: HTMLElement;
  private img: HTMLImageElement;
  private frame: HTMLElement;
  private dot: HTMLElement;
  private hint: HTMLElement;
  private fileInput: HTMLInputElement;
  private nameEl: HTMLElement;
  private fileEl: HTMLElement;
  private shownSrc: string | null = null;
  private state: PictureState | null = null;
  /** The focus point shown while dragging or nudging, before it is written. */
  private pending: Point | null = null;
  private saveTimer = 0;
  private raf = 0;
  private ro: ResizeObserver | null = null;
  private closed = false;

  constructor(private app: App, readonly source: PictureSource, private getSettings: () => PatchworkSettings, private onClosed: () => void) {
    const doc = source.doc;
    this.overlay = createDiv({ cls: "patchwork-overlay" });
    this.overlay.addEventListener("mousedown", (e) => { if (e.target === this.overlay) { e.preventDefault(); this.close(); } });
    this.el = this.overlay.createDiv({ cls: "patchwork-panel patchwork-picture-dialog" });
    this.el.tabIndex = -1;
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-modal", "true");
    this.nameEl = this.el.createSpan({ cls: "patchwork-sr-only" });
    this.nameEl.id = `patchwork-picture-dialog-${++dialogCount}`;
    this.el.setAttribute("aria-labelledby", this.nameEl.id);

    // Built once: a redraw that replaced it would take the focus from Undo or Redo just pressed.
    this.head = this.el.createDiv({ cls: "patchwork-panel-head" });
    const title = this.head.createDiv({ cls: "patchwork-panel-title" });
    setIcon(title.createSpan({ cls: "patchwork-panel-icon is-picture" }), "image");
    title.createSpan({ text: "Picture" });
    this.fileEl = title.createSpan({ cls: "patchwork-panel-count" });
    iconButton(this.head, "undo-2", "Undo", () => this.history("undo"));
    iconButton(this.head, "redo-2", "Redo", () => this.history("redo"));
    iconButton(this.head, "x", "Close", () => this.close());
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

    this.fileInput = this.el.createEl("input", { type: "file", cls: "patchwork-hidden" });
    this.fileInput.accept = "image/*";
    this.fileInput.addEventListener("change", () => {
      const file = this.fileInput.files?.[0];
      this.fileInput.value = "";
      if (file) void this.replaceWith(file);
    });

    this.wirePicture();
    this.el.addEventListener("keydown", this.onKey);
    doc.body.appendChild(this.overlay);
    this.place();
    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(() => { this.place(); this.showFrame(); });
      this.ro.observe(source.cover ?? doc.documentElement);
      this.ro.observe(this.picture);
    }
    this.render();
    this.el.focus({ preventScroll: true });
  }

  isFor(view: EditorView): boolean { return this.source.view === view; }
  isClosed(): boolean { return this.closed; }

  /** Cover the note's pane. */
  private place(): void {
    const r = (this.source.cover ?? this.el.ownerDocument.documentElement).getBoundingClientRect();
    Object.assign(this.overlay.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  }

  onUpdate(u: ViewUpdate): void {
    if (u.view !== this.source.view) return;
    this.source.onUpdate(u);
    if (u.docChanged && !this.raf) this.raf = window.requestAnimationFrame(() => { this.raf = 0; this.render(); });
  }

  closeIfLeft(): void { if (!this.closed && !this.source.stillShown()) this.close(); }

  close(): void {
    if (this.closed) return;
    if (this.source.sameNote()) this.flush();
    this.closed = true;
    window.clearTimeout(this.saveTimer);
    if (this.raf) window.cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.overlay.remove();
    this.onClosed();
  }

  private change(c: PictureChange): void {
    const width = this.getSettings().floatWidth;
    this.source.edit((embed) => changePicture(embed, c, width));
  }

  private history(kind: "undo" | "redo"): void {
    this.flush();
    const doc = this.el.ownerDocument;
    const back = doc.activeElement as HTMLElement | null;
    const key = this.focusKey();
    this.source.history(kind);
    // Obsidian's undo focuses the note's editor: keep the keyboard in the dialog, where it was.
    if (this.el.contains(doc.activeElement)) return;
    if (back && back.isConnected && this.el.contains(back)) back.focus({ preventScroll: true });
    else if (key) this.restoreFocus(key);
    else this.el.focus({ preventScroll: true });
  }

  /** Write a focus point still waiting after a drag or a run of key presses. */
  private flush(): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = 0;
    const p = this.pending;
    this.pending = null;
    if (p) this.change({ kind: "focus", value: p });
  }

  private async replaceWith(file: File): Promise<void> {
    const embeds = await this.source.takeFiles([file], () => !this.closed && this.source.stillShown());
    if (!embeds?.length || this.closed) return;
    this.change({ kind: "replace", embed: embeds[0] });
  }

  // --- drawing ----------------------------------------------------------------------------

  private render(): void {
    if (this.closed) return;
    const at = this.source.read();
    const state = at ? pictureState(at.span.text, this.getSettings().floatWidth) : null;
    if (!at || !state) { new Notice("The picture is no longer in the note."); this.close(); return; }
    this.state = state;
    const name = state.target.split("/").pop() ?? state.target;
    this.nameEl.setText(`Picture ${name}`);

    const restore = this.focusKey();
    this.fileEl.setText(name);

    const src = this.source.imageSrc(at.span);
    if (src !== this.shownSrc) {
      this.shownSrc = src;
      if (src) this.img.src = src; else this.img.removeAttribute("src");
    }
    this.picture.toggleClass("is-missing", !src);
    this.showFrame();

    this.panelHost.empty();
    picturePanel(this.panelHost, {
      state, defaultWidth: this.getSettings().floatWidth,
      change: (c) => { this.flush(); this.change(c); },
      replace: () => this.fileInput.click(),
    });
    this.restoreFocus(restore);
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
    const where = `${Math.round(focus.x)}% across, ${Math.round(focus.y)}% down`;
    this.picture.setAttribute("aria-label", "Focus point");
    this.picture.setAttribute("aria-valuetext", where);
    this.hint.setText(f.width >= 100 && f.height >= 100
      ? "The shape matches the picture, so all of it shows."
      : `Drag on the picture, or use the arrow keys, to choose what stays in view. Focus point: ${where}.`);
  }

  /** Dragging on the picture, or the arrow keys on it, move the focus point. */
  private wirePicture(): void {
    const at = (e: PointerEvent): Point => {
      const r = this.img.getBoundingClientRect();
      return focusAt(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
    };
    let dragging = false;
    this.picture.addEventListener("pointerdown", (e) => {
      if (!this.picture.hasClass("is-cropped") || e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      this.picture.setPointerCapture(e.pointerId);
      this.picture.addClass("is-dragging");
      this.picture.focus({ preventScroll: true });
      this.pending = at(e);
      this.showFrame();
    });
    this.picture.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      this.pending = at(e);
      this.showFrame();
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      this.picture.removeClass("is-dragging");
      this.flush();
    };
    this.picture.addEventListener("pointerup", end);
    this.picture.addEventListener("pointercancel", end);
    this.picture.addEventListener("keydown", (e) => {
      const step = e.shiftKey ? 10 : 1;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!d || !this.picture.hasClass("is-cropped") || !this.state) return;
      e.preventDefault();
      e.stopPropagation();
      const from = this.pending ?? this.state.focus;
      const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));
      this.pending = { x: clamp(from.x + d[0]), y: clamp(from.y + d[1]) };
      this.showFrame();
      window.clearTimeout(this.saveTimer);
      this.saveTimer = window.setTimeout(() => this.flush(), NUDGE_SAVE_MS);
    });
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === "Tab" && !e.altKey && !e.metaKey && !e.ctrlKey) { moveTab(e, tabStops(this.el)); return; }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.close(); return; }
    // Undo and redo the note's changes, except in the caption field, which keeps its own.
    const key = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && (key === "z" || key === "y") && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      e.stopPropagation();
      this.history(key === "y" || e.shiftKey ? "redo" : "undo");
    }
  };

  /** What had focus inside the panel, to find again after a redraw. */
  private focusKey(): string | null {
    const a = this.el.ownerDocument.activeElement as HTMLElement | null;
    if (!a || !this.panelHost.contains(a)) return null;
    if (a.dataset.key) return `[data-key="${CSS.escape(a.dataset.key)}"]`;
    return a.classList.length ? `.${CSS.escape(a.classList[0])}` : null;
  }

  private restoreFocus(selector: string | null): void {
    if (!selector) return;
    // A picked choice is redrawn under its new value: fall back to the pressed button of its row.
    const group = selector.match(/data-key="([a-z]+):/)?.[1];
    const next = this.panelHost.querySelector<HTMLElement>(selector)
      ?? (group ? this.panelHost.querySelector<HTMLElement>(`[data-key^="${group}:"].is-active`) : null);
    (next ?? this.el).focus({ preventScroll: true });
  }
}

/** Owns the one open Picture dialog. */
export class PictureDialogController {
  private dialog: PictureDialog | null = null;
  constructor(private app: App, private getSettings: () => PatchworkSettings) {}

  /** Open the dialog on the picture whose embed starts at `pos`. */
  open(view: EditorView, pos: number): void {
    this.dialog?.close();
    this.dialog = null;
    // It can close itself while opening (no picture there); a closed dialog is not kept.
    const dialog = new PictureDialog(this.app, new PictureSource(this.app, view, pos, this.getSettings), this.getSettings, () => {
      if (this.dialog && this.dialog.isClosed()) this.dialog = null;
    });
    if (!dialog.isClosed()) this.dialog = dialog;
  }

  onUpdate(u: ViewUpdate): void { this.dialog?.onUpdate(u); }
  closeIfLeft(): void { this.dialog?.closeIfLeft(); }
  close(): void { this.dialog?.close(); }
}
