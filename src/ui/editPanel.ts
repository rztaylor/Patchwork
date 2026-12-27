// The floating editor panel for one gallery or collage, or for a new one. It never owns state about
// the block: every action rewrites the block's text through its source (the note, or a draft), and the
// panel redraws from that text afterwards.
import { App, Editor, MarkdownView, Modal, Notice, Scope, TFile } from "obsidian";
import { EditorView, ViewUpdate } from "@codemirror/view";
import { canInsertDraft, convertDraft, draftHint } from "../core/draft";
import { altArrow, applyRearrange, canRemove, dropAccepted, dropRearrange, dropSide, keepIndex, layoutLockFor, MIN_IMAGES, placeEmbeds, removePicture, replacing, tapSlot, trayDrop, type LayoutLock, type Place, type Rearrange } from "../core/arrange";
import { applyPictureAction } from "../core/regroup";
import { pictureInBlock } from "../core/noteLines";
import { blankAfter, collageToGallery, convertPadding, galleryToCollage, removeStrayCollageHeaders, splitCollage } from "../core/convert";
import { isImageFile, type TrayOrder } from "../core/files";
import { drawnPictures } from "../core/drawnPictures";
import { followPictures } from "../core/followPictures";
import { groupAfterAnchor } from "../core/keyboard";
import { collageGeometry, type CollageGeometry, type Template } from "../core/templates";
import type { PatchworkSettings } from "../core/settings";
import { DraftSource, type NewBlock } from "./draftSource";
import { dropTargetAt, enableDrag, type DragOptions, type Side } from "./dragSwap";
import { moveTab, redrawKeepingFocus, tabStops } from "./focusTrap";
import { DialogShell } from "./dialogShell";
import { imageActions } from "./imageActions";
import { buildTray, newTrayState, watchTray } from "./imageTray";
import { layoutControls } from "./layoutControls";
import type { PanelContext } from "./panelContext";
import { NoteSource, type Block, type DraftPanelSource, type PanelSource } from "./panelSource";
import { CollageDropSource, type CollageDrop } from "./collageDropSource";
import { positionView } from "./positionView";
import { watchPresses, type PressWatch } from "./pressWatch";
import { cellAspectFor } from "./schematic";
import { dialogTitle, kindInfo } from "./blockKinds";
import { appendTypeIcon } from "./typeIcons";

export class EditPanel {
  private shell: DialogShell;
  private el: HTMLElement;
  private body: HTMLElement;
  /** Set when editing a block in the note; null for a draft. */
  private note: NoteSource | null;
  /** A new block, or a collage a picture was dropped onto: written into the note only on commit. */
  private draft: DraftPanelSource | null;
  /** Keeps Obsidian's hotkeys away from the note while a new block is open. */
  private scope: Scope | null = null;
  private confirm: Modal | null = null;
  private saving = false;
  private selected: number | null = null;
  private cleanups: (() => void)[] = [];
  private mode: { index: number } | null = null; // set while positioning one image
  /** The image tray's filter, search, focus and place in the list, kept across redraws. */
  private tray = newTrayState();
  private onPaste = (e: ClipboardEvent) => this.handlePaste(e);
  private aspects = new Map<string, number>();
  private raf = 0;
  private closed = false;
  /** Where each picture drawn is in the block now, as the note may change before a redraw. */
  private drawn = drawnPictures();
  /** A press in the dialog: a redraw would end its drag, or lose its click. */
  private press: PressWatch;
  /** A redraw came while the dialog was in use, and runs once it is not. */
  private waiting = false;
  /** The next redraw does not wait: what is drawn no longer stands for the block. */
  private overdue = false;
  /** A change of the dialog's own being written, and whether the pictures keep their places in it. */
  private writing: "inPlace" | "moves" | null = null;
  /** The body is being replaced: a field taken off the page may report a change nobody made. */
  private swapping = false;
  private stopWatchingTray: () => void;
  /** What the dialog's parts (tray, previews, Position view, side controls) work through. */
  private ctx: PanelContext;
  constructor(
    private app: App,
    private source: PanelSource,
    private templates: Template[],
    private getSettings: () => PatchworkSettings,
    setTrayOrder: (order: TrayOrder) => void,
    private onClosed: () => void,
  ) {
    this.note = source.kind === "note" ? (source as NoteSource) : null;
    this.draft = source.kind === "note" ? null : (source as DraftPanelSource);
    this.selected = this.draft?.initialSelected ?? null;
    const isSaving = (): boolean => this.saving;
    const shell = (): DialogShell => this.shell;
    this.ctx = {
      app, source, templates, getSettings, setTrayOrder,
      isDraft: this.draft !== null,
      get saving() { return isSaving(); },
      aspects: this.aspects,
      edit: (fn) => this.editInPlace(fn),
      editPicture: (i, fn) => { const at = this.placeOf(i); if (at !== null) this.editInPlace((t) => fn(t, at)); },
      get pending() { return shell().pending; },
      history: (kind) => this.shell.history(kind),
      requestClose: () => this.requestClose(),
      scheduleRender: () => this.scheduleRender(),
      addCleanup: (fn) => { this.cleanups.push(fn); },
      geometry: (b) => this.geometry(b),
      head: (o) => this.shell.head(o).head,
    };
    const doc = source.doc;
    // A dimmed overlay with the dialog centred in it: over the note's pane when editing (every edit is
    // already in the note, so clicking outside simply closes), over the window for a new collage.
    this.shell = new DialogShell({
      doc, cover: source.cover, nameId: "patchwork-panel-name",
      onOutside: () => this.requestClose(),
      onEscape: () => { if (this.mode) this.leavePosition(); else this.requestClose(); },
      history: (kind) => this.history(kind),
      onTab: (e) => this.keepFocusInside(e),
      onKey: (e) => this.onKey(e),
    });
    this.el = this.shell.el;
    if (this.draft) {
      // A file dropped beside the dialog must not be opened by the window.
      this.shell.overlay.addEventListener("dragover", (e) => e.preventDefault());
      this.shell.overlay.addEventListener("drop", (e) => e.preventDefault());
      this.scope = new Scope();
      app.keymap.pushScope(this.scope);
    }
    this.body = this.el.createDiv({ cls: "patchwork-panel-body" });
    doc.addEventListener("paste", this.onPaste, true);
    // A redraw that waited runs when a press ends, a key is let go or a field is left.
    const settle = () => { if (this.waiting) this.scheduleRender(); };
    this.press = watchPresses(this.el, doc, settle);
    this.el.addEventListener("focusout", settle);
    this.el.addEventListener("keyup", settle);
    this.stopWatchingTray = watchTray(app, this.tray, () => source.sourcePath());
    this.el.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); });
    this.el.addEventListener("drop", (e) => this.handleFileDrop(e));
    this.shell.show();
    this.render();
    // A new block starts with picking images, so typing searches for one straight away.
    const search = source.kind === "new" ? this.body.querySelector<HTMLElement>(".patchwork-search") : null;
    (search ?? this.el).focus({ preventScroll: true });
  }

  /** Re-point the panel at another block in the same editor. */
  retarget(pos: number): void {
    if (this.note) this.note.pos = pos;
    this.drawn.forget();
    this.selected = null;
    this.render();
  }

  isFor(view: EditorView): boolean { return this.note?.view === view; }
  isClosed(): boolean { return this.closed; }

  /** Close if the note being edited is no longer the one on screen. */
  closeIfLeft(): void {
    if (this.closed || this.source.stillShown()) return;
    const notice = this.draft && !this.saving ? this.draft.discardedNotice() : null;
    if (notice) new Notice(notice);
    this.close();
  }

  /**
   * Close at the user's request: a new block with images in it asks before it is thrown away. A collage
   * a picture was dropped onto just closes, leaving the note as it was.
   */
  private requestClose(): void {
    if (!this.draft) { this.close(); return; }
    if (this.saving || this.confirm) return;
    if (!this.draft.askBeforeDiscard || !this.draft.read().spans.length) { this.close(); return; }
    const modal = new Modal(this.app);
    this.confirm = modal;
    const noun = this.draft.noun();
    modal.titleEl.setText(`Discard ${noun === "images" ? "these" : "this"} ${noun}?`);
    modal.contentEl.createEl("p", { text: `${noun === "images" ? "They have" : "It has"} not been inserted into the note.` });
    const row = modal.contentEl.createDiv({ cls: "modal-button-container" });
    row.createEl("button", { text: "Keep editing" }).addEventListener("click", () => modal.close());
    row.createEl("button", { text: "Discard", cls: "mod-warning" }).addEventListener("click", () => this.close());
    modal.onClose = () => {
      this.confirm = null;
      if (!this.closed) this.el.focus({ preventScroll: true });
    };
    modal.open();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.confirm?.close();
    this.shell.pending.flush();
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
    this.el.ownerDocument.removeEventListener("paste", this.onPaste, true);
    this.press.stop();
    this.stopWatchingTray();
    this.shell.close();
    if (this.scope) this.app.keymap.popScope(this.scope);
    if (this.raf) window.cancelAnimationFrame(this.raf);
    this.source.dispose();
    if (this.draft?.stillShown()) this.draft.focusNote();
    this.onClosed();
  }

  private async insert(): Promise<void> {
    const draft = this.draft;
    if (!draft || this.saving || !this.canInsert(draft.read())) return;
    this.shell.pending.flush();
    this.saving = true;
    this.render();
    const done = await draft.commit(() => { this.closeIfLeft(); return !this.closed; });
    this.saving = false;
    if (done) this.close();
    else this.render();
  }

  private canInsert(b: Block): boolean { return canInsertDraft(b.kind, b.spans.length); }

  /** Redraw on the next frame (once, however many images report in), or when the dialog is no longer in use. */
  private scheduleRender(): void {
    if (!this.raf) this.raf = window.requestAnimationFrame(() => { this.raf = 0; this.redraw(); });
  }

  /** Whether a redraw would take something out of the user's hands: a press or drag, or a caption being typed. */
  private inUse(): boolean { return this.press.down || (!this.mode && this.shell.pending.pending); }

  private redraw(): void {
    if (!this.sameNote()) { this.closeIfLeft(); return; }
    if (!this.overdue) {
      this.waiting = this.inUse();
      if (this.waiting) return;
      this.shell.pending.flush(); // a focus point moved by the arrow keys
    }
    this.render();
  }

  /** Called for every editor update. */
  onUpdate(u: ViewUpdate): void {
    if (!this.note || u.view !== this.note.view || !u.docChanged) return;
    // With another note in the editor there is no block to follow: the redraw closes the dialog.
    if (this.sameNote()) {
      const now = this.note.onUpdate(u);
      if (!this.writing) this.follow(now);
      else if (this.writing === "moves") this.drawn.follow(now);
    }
    this.scheduleRender();
  }

  /**
   * The note changed from outside the dialog, and the block's picture i is now picture `now[i]`. What the
   * dialog holds goes with its picture; a picture that cannot be told for certain is let go, and what was
   * waiting for it is dropped, so nothing is written to another one.
   */
  private follow(now: (number | null)[]): void {
    const to = (i: number | null) => (i === null ? null : now[i] ?? null);
    this.drawn.follow(now);
    const held = this.mode?.index ?? this.selected;
    const at = to(held);
    const lost = held !== null && at === null;
    this.selected = to(this.selected);
    if (this.mode) this.mode = at === null ? null : { index: at };
    if (lost && this.shell.pending.pending) {
      this.shell.pending.cancel();
      new Notice(LOST);
    }
    if (lost || this.drawn.lost) this.overdue = true;
  }

  /** Where the picture drawn as number `i` is in the block now, for a change to it; null, saying so, if that cannot be told. */
  private placeOf(i: number): number | null { return this.orSayLost(this.drawn.at(i)); }

  private orSayLost(at: number | null): number | null {
    if (at === null) new Notice(LOST);
    return at;
  }

  /** Whether the note being edited is still the one in its editor: nothing is written into another. */
  private sameNote(): boolean { return this.note?.sameNote() ?? true; }

  // --- reading the block ------------------------------------------------------------------

  private read(): Block | null { return this.source.read(); }

  /** The block as it is now, with anything waiting to be saved written into it. */
  private current(): Block | null {
    this.shell.pending.flush();
    return this.read();
  }

  /** Apply a rewrite of the block's text as one undo step. The pictures may move, so the redraw does not wait. */
  private edit(fn: (text: string) => string): void {
    if (this.saving || !this.sameNote()) return;
    this.shell.pending.flush(); // a waiting focus point or caption is its own undo step, before this one
    this.write("moves", () => this.source.edit(fn));
  }

  /** Apply a rewrite that leaves the pictures in their places, from what the dialog drew: its redraw can wait. */
  private editInPlace(fn: (text: string) => string): void {
    if (this.saving || this.swapping || !this.sameNote()) return;
    this.shell.pending.flush();
    // The block drawn is gone from the note, and another may be where it was.
    if (this.drawn.lost) return;
    this.write("inPlace", () => this.source.edit(fn));
  }

  private history(kind: "undo" | "redo"): void {
    if (this.saving) return;
    this.write("moves", () => this.source.history(kind));
  }

  /** Make a change of the dialog's own, and redraw for it: without waiting if the pictures may have moved. */
  private write(what: "inPlace" | "moves", change: () => void): void {
    const was = this.draft?.read().text;
    this.writing = what;
    try { change(); } finally { this.writing = null; }
    if (what === "moves") {
      // The note reports its own changes through onUpdate; a draft has nothing that would.
      if (this.draft && was !== undefined) {
        const now = this.draft.read().text;
        this.drawn.follow(followPictures(was, { from: 0, to: was.length }, now, { from: 0, to: now.length }));
      }
      this.drawn.outdate();
      this.overdue = true;
    }
    this.scheduleRender();
  }

  // --- actions ----------------------------------------------------------------------------

  /** Swap or move pictures as one undo step (an Auto collage is locked in the same edit). */
  private rearrange(r: Rearrange): void {
    const lock = this.layoutLock();
    this.edit((t) => applyRearrange(t, r, lock));
  }

  /** The layout an Auto collage is showing now, to lock it to before its pictures change (see layoutLockFor). */
  private layoutLock(): LayoutLock {
    const b = this.read();
    if (!b || b.kind !== "collage") return null;
    return layoutLockFor({ kind: b.kind, templateId: b.templateId, count: b.spans.length }, this.geometry(b));
  }

  /** How many images a template holds, by id. */
  private countOf = (id: string) => this.templates.find((x) => x.id === id)?.count;

  /** Remove the picture drawn as number `drawn`. */
  private remove(drawn: number): void {
    const b = this.current();
    const i = this.placeOf(drawn);
    if (i === null) return;
    if (!b || !canRemove(b.spans.length, this.draft !== null)) { new Notice(`A ${kindInfo(b?.kind ?? "gallery").noun} needs at least ${MIN_IMAGES} images.`); return; }
    this.edit((t) => removePicture(t, i, this.countOf)); // one undo step, header included
    this.selected = null;
  }

  // --- adding and replacing images ----------------------------------------------------------

  /** Put image embeds into the block at `place` (the end, with none) as one undo step; see placeEmbeds. */
  private applyEmbeds(embeds: string[], place: Place | null): void {
    const lock = this.layoutLock();
    this.edit((text) => placeEmbeds(text, embeds, place, this.countOf, lock));
    this.selected = null;
  }

  /** Add images from disk, paste or drop at `place` (the end, with none). */
  private async addNewFiles(files: File[], place: Place | null): Promise<void> {
    if (this.saving) return;
    const images = files.filter(isImageFile);
    if (!images.length) { if (files.length) new Notice("Only image files can be added."); return; }
    const embeds = await this.source.takeFiles(images, () => { this.closeIfLeft(); return !this.closed; });
    if (!embeds) return;
    this.applyEmbeds(embeds, place);
    // Images pasted or dropped while the search box has focus: Undo should now take them out, not undo typing.
    if (this.el.ownerDocument.activeElement?.hasClass("patchwork-search")) this.el.focus({ preventScroll: true });
  }

  /** Clicking a tray image replaces the selected slot, or adds to the end if none is selected. */
  private trayPick(file: TFile): void {
    const b = this.read();
    if (!b) return;
    this.applyEmbeds([this.source.linkFor(file)], replacing(this.selected));
  }

  private handlePaste(e: ClipboardEvent): void {
    const files = Array.from(e.clipboardData?.files ?? []).filter(isImageFile);
    if (!files.length) return; // plain text (e.g. into the search box) is left alone
    // A paste aimed somewhere else (another pane, say) is not ours.
    const target = e.target as Node;
    if (target !== this.el.ownerDocument.body && !this.el.contains(target)) return;
    e.preventDefault();
    e.stopPropagation();
    void this.addNewFiles(files, replacing(this.selected));
  }

  private handleFileDrop(e: DragEvent): void {
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (!files.length) return;
    e.preventDefault();
    // On a picture, or in the gap beside a gallery picture, a file goes where a tray picture dropped there
    // would; anywhere else, at the end.
    const b = this.read();
    const slot = b ? dropTargetAt(this.el.ownerDocument, "[data-slot]", e.clientX, e.clientY, b.kind === "gallery") : null;
    if (!slot || !b || !this.el.contains(slot)) { void this.addNewFiles(files, null); return; }
    const at = this.placeOf(Number(slot.dataset.slot));
    if (at !== null) void this.addNewFiles(files, trayDrop(b.kind, at, dropSide(e.clientX, slot.getBoundingClientRect())));
  }

  /**
   * Turn a collage into an auto-gallery or the reverse. Blank lines are added where the new block
   * would otherwise merge with a neighbouring quote or paragraph.
   */
  private convert(): void {
    const b = this.current();
    if (!b || (this.draft && !this.draft.canConvert)) return;
    // A gallery would not display as one, so a draft is not turned into it (a block in the note still is),
    // unless the draft was opened to insert images however they show.
    if (this.draft && !this.draft.forImages && b.kind === "collage" && !this.getSettings().enabled) { new Notice(GALLERIES_OFF); return; }
    if (this.draft) {
      this.edit(convertDraft);
      this.selected = null;
      return;
    }
    const note = this.note;
    if (!note) return;
    const { prev, next } = note.neighbours();
    const into = kindInfo(b.kind).convertsTo;
    const gallery = into === "gallery" ? collageToGallery(b.text) : null;
    if (into === "gallery" && !gallery) { new Notice("This collage has text between its images, so it can't become a gallery without losing it."); return; }
    const { pre, post } = convertPadding(into, prev, next);
    this.edit((t) => pre + (gallery ?? galleryToCollage(t)) + post); // the note then points past the blank line
    this.selected = null;
  }

  /** Split the block in two before the picture drawn as number `drawn`, in one edit, so it is one undo step. */
  private split(drawn: number): void {
    const b = this.current();
    const i = this.placeOf(drawn);
    if (!b || i === null) return;
    if (b.kind === "gallery") { this.regroupGallery(b, i, "split"); return; }
    const split = splitCollage(b.text, [i, b.spans.length - i]);
    if (!split) { new Notice("This collage can't be split: it needs one image per line, with nothing else between the images."); return; }
    if (!this.note) return;
    this.edit(() => split + blankAfter(this.note!.neighbours().next));
    this.selected = null;
    new Notice("Split into 2 collages");
  }

  /**
   * Split this gallery before picture i, or take picture i out of it, in one edit. The gallery may now be
   * a single picture or two blocks, so the dialog closes, saying what happened.
   */
  private regroupGallery(b: Block, i: number, action: "split" | "takeOut"): void {
    const lines = b.text.split("\n");
    const at = pictureInBlock(lines, 0, lines.length - 1, i);
    const after = at ? applyPictureAction(lines, at, action, { sameLine: this.getSettings().sameLine }) : null;
    if (!after) return;
    this.edit(() => after.join("\n"));
    this.close();
    new Notice(action === "split" ? "Split into two galleries" : "Taken out of the gallery");
  }

  /** Take the picture drawn as number `drawn` out of this gallery. */
  private takeOut(drawn: number): void {
    const b = this.current();
    const i = this.placeOf(drawn);
    if (b && i !== null) this.regroupGallery(b, i, "takeOut");
  }

  /** The Position view for the picture drawn as number `drawn`. */
  private openPosition(drawn: number): void {
    this.shell.pending.flush();
    const i = this.drawn.at(drawn);
    if (i !== null) this.mode = { index: i };
    this.render();
  }

  /** Back from the Position view with nothing selected. */
  private leavePosition(): void {
    this.shell.pending.flush();
    this.mode = null;
    this.selected = null;
    this.render();
  }

  /** The slot drawn as number `drawn` clicked, or chosen with the keyboard. */
  private tap(drawn: number): void {
    this.shell.pending.flush();
    const i = this.drawn.at(drawn);
    if (i !== null) this.selected = tapSlot(this.selected, i);
    this.render();
  }

  /** A slot dropped on a collage cell (swap), or into a gallery gap (move there); both as numbers drawn. */
  private drop(drawnFrom: number, drawnTo: number, side: Side | undefined): void {
    const b = this.current();
    const from = this.placeOf(drawnFrom);
    const to = from === null ? null : this.placeOf(drawnTo);
    if (!b || from === null || to === null) return;
    this.selected = null;
    const change = dropRearrange(b.kind, from, to, side, b.spans.length);
    if (change) this.rearrange(change);
  }

  /** A tray picture dropped on the slot drawn as number `drawn`: a collage cell is replaced; in a gallery it goes into the gap the marker showed. */
  private dropFromTray(file: TFile, drawn: number, side: Side | undefined): void {
    const b = this.current();
    const slot = this.placeOf(drawn);
    if (b && slot !== null) this.applyEmbeds([this.source.linkFor(file)], trayDrop(b.kind, slot, side));
  }

  /**
   * The hidden file picker behind Replace, for the picture drawn as number `drawn`. The dialog may be
   * redrawn while the picker is open, so the picture is held on to from the moment it opens.
   */
  private replaceInput(drawn: number): HTMLInputElement {
    let picture = (): number | null => null;
    const input = this.shell.fileInput(false, (files) => {
      const i = this.orSayLost(picture());
      if (i !== null) void this.addNewFiles(files, replacing(i));
    });
    input.addEventListener("click", () => { picture = this.drawn.hold(drawn); });
    return input;
  }

  /** In a gallery every drag drops between pictures; a drop next to the dragged slot itself would change nothing. */
  private galleryDrops(b: Block): DragOptions["between"] {
    if (b.kind !== "gallery") return undefined;
    return {
      accepts: (item, target, side) => dropAccepted(item.dataset.slot === undefined ? undefined : Number(item.dataset.slot), Number(target.dataset.slot), side, b.spans.length),
    };
  }

  /** Keys of this dialog's own; Tab, Escape, Undo and Redo are the shell's (dialogShell.ts). */
  private onKey(e: KeyboardEvent): void {
    if (e.altKey && this.selected !== null && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      const b = this.read();
      const step = b ? altArrow(b.kind, this.selected, e.key === "ArrowLeft" ? -1 : 1, b.spans.length) : null;
      if (!step) return;
      e.preventDefault();
      this.selected = step.selected;
      this.rearrange(step.change);
    }
  }

  // --- drawing ----------------------------------------------------------------------------

  private render(): void {
    if (this.closed) return;
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
    // What waited was typed or moved in the view being replaced: whoever wants it kept writes it first.
    this.shell.pending.cancel();
    let b = this.read();
    if (b?.kind === "collage") {
      // Collage headers left inside by joining two collages are removed quietly (one undo step), and the
      // panel carries on with the cleaned block.
      const clean = removeStrayCollageHeaders(b.text);
      if (clean !== b.text) {
        this.edit(() => clean);
        b = this.read();
      }
    }
    if (!b) { this.close(); return; }
    if (this.raf) { window.cancelAnimationFrame(this.raf); this.raf = 0; }
    this.drawn.draw(b.spans.length);
    this.waiting = this.overdue = false;
    this.selected = keepIndex(this.selected, b.spans.length);
    if (this.mode && keepIndex(this.mode.index, b.spans.length) === null) this.mode = null;
    if (this.mode) {
      const i = this.mode.index;
      const view = positionView(this.ctx, {
        block: b, index: i, cellAspect: cellAspectFor(this.ctx, b, i),
        leave: () => this.leavePosition(),
      });
      this.showView(...view.nodes);
      view.focus.focus({ preventScroll: true });
      return;
    }

    // What the draft goes in as now: a gallery draft with one image is a single image (PAT-202).
    const noun = this.draft?.noun() ?? b.kind;
    const name = `${this.source.kind === "new" ? "New" : "Edit"} ${noun}`;
    this.shell.setName(this.draft ? name : "Edit images");
    // Titled like the Picture dialog: the type's icon in its own colour, then its name. The icon and word carry
    // the type; the colour only supports them. A new block is told apart by its Insert and Cancel buttons, so
    // the title needs no "New" or "Edit".
    const { head } = this.shell.head({
      ...dialogTitle(noun),
      // Left out where it would only repeat the title: "Image", and "Images" with none added yet.
      count: noun === "image" || (noun === "images" && !b.spans.length) ? undefined : `${b.spans.length} image${b.spans.length === 1 ? "" : "s"}`,
      close: () => this.requestClose(),
    });

    const slots = { selected: this.selected, tap: (i: number) => this.tap(i), remove: (i: number) => { this.remove(i); this.render(); } };
    const schematic = kindInfo(b.kind).schematic(this.ctx, b, slots);
    // Collage slots are dragged onto each other; gallery slots between each other. Tray images (wired
    // below) go onto a collage slot or between gallery slots the same way.
    this.cleanups.push(enableDrag({
      container: schematic,
      scope: this.el,
      itemSelector: "[data-slot]",
      dropSelector: "[data-slot]",
      between: this.galleryDrops(b),
      onTap: (el) => this.tap(Number(el.dataset.slot)),
      onDrop: (el, target, side) => this.drop(Number(el.dataset.slot), Number(target.dataset.slot), side),
    }));

    // With an image selected, its buttons span the footer and its caption sits beside the whole-block
    // buttons: two containers, each a cell of the footer's grid (styles.css).
    const actions = createDiv();
    actions.className = "patchwork-panel-actions";
    let captionActions: HTMLElement | null = null;
    if (this.selected !== null) {
      const i = this.selected;
      actions.addClass("is-wide");
      captionActions = createDiv();
      captionActions.className = "patchwork-panel-actions";
      imageActions(actions, this.ctx, {
        captionParent: captionActions,
        block: b, index: i,
        position: () => this.openPosition(i),
        replaceInput: this.replaceInput(i),
        split: () => this.split(i),
        takeOut: () => this.takeOut(i),
        remove: () => this.remove(i),
      });
    } else {
      const inserting = this.draft ? draftHint(b.kind, b.spans.length, this.getSettings().enabled) : null;
      const editing = b.spans.length >= MIN_IMAGES ? `Select an image to edit it. ${kindInfo(b.kind).dragHint}` : null;
      actions.createSpan({ cls: "patchwork-panel-hint", text: [inserting, editing].filter(Boolean).join(" ") });
    }

    const main = createDiv();
    main.className = "patchwork-panel-main has-side";
    const left = main.createDiv({ cls: "patchwork-col" });
    left.append(schematic);
    // Shown whatever is selected: what Add and Cancel do with the dropped picture (PAT-156).
    if (this.draft?.hint) left.createDiv({ cls: "patchwork-panel-hint patchwork-drop-hint", text: this.draft.hint });
    const addInput = this.shell.fileInput(true, (files) => void this.addNewFiles(files, null));

    const side = main.createDiv({ cls: "patchwork-col" });
    layoutControls(side, this.ctx, b, () => this.body.querySelector<HTMLElement>(".patchwork-schematic-grid"));
    const tray = buildTray(side, this.ctx, this.tray, {
      block: b, addInput, scope: this.el, between: this.galleryDrops(b),
      pick: (f) => this.trayPick(f),
      dropOnSlot: (f, i, side) => this.dropFromTray(f, i, side),
    });
    side.append(addInput);
    const footer = createDiv();
    footer.className = "patchwork-panel-footer has-block";
    footer.append(actions);
    if (captionActions) footer.append(captionActions);
    const block = footer.createDiv({ cls: "patchwork-footer-block" });
    if (!this.draft || this.draft.canConvert) {
      const target = kindInfo(b.kind).convertsTo;
      const conv = block.createEl("button", { cls: "patchwork-convert-btn" });
      appendTypeIcon(conv, target);
      conv.createSpan({ text: `Convert to ${target}` });
      const tooFew = this.draft !== null && target === "collage" && !canInsertDraft(target, b.spans.length);
      conv.disabled = this.saving || tooFew;
      conv.title = tooFew ? `A collage needs at least ${MIN_IMAGES} images` : this.draft ? kindInfo(b.kind).convertHint.draft : kindInfo(b.kind).convertHint.note;
      conv.addEventListener("click", () => this.convert());
    }
    if (this.draft) {
      const cancel = block.createEl("button", { text: "Cancel" });
      cancel.disabled = this.saving;
      cancel.addEventListener("click", () => this.requestClose());
      const insert = block.createEl("button", { text: this.saving ? "Saving…" : this.draft.commitLabel, cls: "mod-cta patchwork-insert" });
      insert.disabled = this.saving || !this.canInsert(b);
      insert.addEventListener("click", () => void this.insert());
    } else {
      const done = block.createEl("button", { text: "Done", cls: "mod-cta" });
      done.addEventListener("click", () => this.close());
    }
    // A moved image stays focused, as Alt+arrow changes which slot is selected; a tray image's name changes
    // once it is used ("… (already used)"), so it is found by its place.
    redrawKeepingFocus(this.body, this.el, () => this.showView(head, main, footer), (was) => {
      const selector = was.dataset.slot !== undefined ? `[data-slot="${this.selected ?? was.dataset.slot}"]`
        : was.dataset.tile !== undefined ? `[data-tile="${this.tray.focus}"]` : null;
      return selector ? this.body.querySelector<HTMLElement>(selector) : null;
    });
    tray.restoreScroll();
  }

  /** Put a newly drawn view in the dialog, in place of the one there. */
  private showView(...nodes: HTMLElement[]): void {
    this.swapping = true;
    try { this.body.replaceChildren(...nodes); } finally { this.swapping = false; }
  }

  /**
   * The dialog is modal: Tab and Shift+Tab wrap around at its ends instead of reaching the note behind.
   * The selected image's actions (shape, replace, remove, caption) come straight after it, not after the
   * tray at the foot of the panel, so they are a Tab or two from the image they act on.
   */
  private keepFocusInside(e: KeyboardEvent): void {
    const selected = this.el.querySelector(".patchwork-slot.is-selected");
    moveTab(e, groupAfterAnchor(tabStops(this.el), (n) => !!selected && !!n.closest(".patchwork-panel-actions"),
      (n) => !!selected && selected.contains(n)));
  }

  /** The collage's layout, worked out exactly as the page does (collageGeometry). */
  private geometry(b: Block): CollageGeometry {
    const aspects = b.spans.map((s) => this.aspects.get(s.embed.target));
    return collageGeometry(b.templateId, aspects, this.templates, b.overrides, this.getSettings().collageHeight);
  }
}

const LOST = "The note changed, and it is no longer certain which picture this was, so your change was not saved.";
const GALLERIES_OFF = 'Galleries are turned off, so these images would not show as one. Turn on "Lay out consecutive images" in Patchwork\'s settings.';

/** Owns the single open panel. */
export class EditPanelController {
  private panel: EditPanel | null = null;
  constructor(private app: App, private getTemplates: () => Template[], private getSettings: () => PatchworkSettings, private setTrayOrder: (order: TrayOrder) => void) {}

  open(view: EditorView, pos: number): void {
    if (this.panel?.isFor(view)) { this.panel.retarget(pos); return; }
    this.panel?.close();
    this.panel = null;
    this.show(new NoteSource(this.app, view, pos, this.getSettings));
  }

  /** The editor on a draft of the collage a picture was dropped onto, with the picture added (PAT-156). */
  openCollageDrop(drop: CollageDrop): void {
    this.panel?.close();
    this.show(new CollageDropSource(this.app, drop, (id) => this.getTemplates().find((t) => t.id === id)?.count));
  }

  /** The most pictures any collage layout holds. */
  maxCollageCount(): number { return Math.max(0, ...this.getTemplates().map((t) => t.count)); }

  /** A new collage, gallery or single image at the cursor (or in place of the selected images). */
  openDraft(editor: Editor, view: MarkdownView, what: NewBlock): void {
    if (what === "gallery" && !this.getSettings().enabled) { new Notice(GALLERIES_OFF); return; }
    this.panel?.close();
    this.show(new DraftSource(this.app, editor, view, what, () => this.getSettings().enabled));
  }

  private show(source: PanelSource): void {
    const panel = new EditPanel(this.app, source, this.getTemplates(), this.getSettings, this.setTrayOrder, () => { this.panel = null; });
    // It can close itself while opening (no block to edit); a dead panel must not be kept.
    if (!panel.isClosed()) this.panel = panel;
  }

  onUpdate(u: ViewUpdate): void { this.panel?.onUpdate(u); }
  closeIfLeft(): void { this.panel?.closeIfLeft(); }
  close(): void { this.panel?.close(); }
}
