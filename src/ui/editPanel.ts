// The floating editor panel for one gallery or collage, or for a new one. It never owns state about
// the block: every action rewrites the block's text through its source (the note, or a draft), and the
// panel redraws from that text afterwards.
import { App, Editor, MarkdownView, Modal, Notice, Scope, TFile } from "obsidian";
import { EditorView, ViewUpdate } from "@codemirror/view";
import { convertDraft } from "../core/draft";
import { appendEmbed, blankAfter, collageToGallery, convertPadding, fitTemplateToCount, galleryToCollage, insertEmbed, moveEmbed, moveToGap, pinLayout, removeEmbed, removeStrayCollageHeaders, replaceEmbed, splitCollage, swapEmbeds } from "../core/edit";
import { isImageFile } from "../core/files";
import { groupAfterAnchor } from "../core/keyboard";
import { collageGeometry, type CollageGeometry, type Template } from "../core/templates";
import type { PatchworkSettings } from "../core/settings";
import { DraftSource } from "./draftSource";
import { enableDrag, type DragOptions, type Side } from "./dragSwap";
import { moveTab, tabStops } from "./focusTrap";
import { imageActions } from "./imageActions";
import { buildTray, newTrayState } from "./imageTray";
import { layoutControls } from "./layoutControls";
import { gapOf, iconButton, MIN_IMAGES, type PanelContext } from "./panelContext";
import { NoteSource, type Block, type PanelSource } from "./panelSource";
import { positionView } from "./positionView";
import { cellAspectFor, collageSchematic, gallerySchematic } from "./schematic";
import { appendTypeIcon } from "./typeIcons";

let panelCount = 0;

export class EditPanel {
  private overlay: HTMLElement;
  private el: HTMLElement;
  private body: HTMLElement;
  /** Set when editing a block in the note; null for a new one. */
  private note: NoteSource | null;
  private draft: DraftSource | null;
  /** Keeps Obsidian's hotkeys away from the note while a new block is open. */
  private scope: Scope | null = null;
  private confirm: Modal | null = null;
  private saving = false;
  private ro: ResizeObserver | null = null;
  private selected: number | null = null;
  private cleanups: (() => void)[] = [];
  private mode: { index: number } | null = null; // set while positioning one image
  /** The image tray's filter, search and focus, kept across redraws. */
  private tray = newTrayState();
  /** The dialog's name for assistive technology, kept out of aria-label so Obsidian shows no tooltip for it. */
  private nameEl: HTMLElement;
  private onPaste = (e: ClipboardEvent) => this.handlePaste(e);
  private aspects = new Map<string, number>();
  private raf = 0;
  private closed = false;
  /** Saves a keyboard nudge that is still waiting to be written. */
  private flush: (() => void) | null = null;
  /** What the dialog's parts (tray, previews, Position view, side controls) work through. */
  private ctx: PanelContext;
  constructor(
    private app: App,
    private source: PanelSource,
    private templates: Template[],
    private getSettings: () => PatchworkSettings,
    private onClosed: () => void,
  ) {
    this.note = source instanceof NoteSource ? source : null;
    this.draft = source instanceof DraftSource ? source : null;
    const panel = this;
    this.ctx = {
      app, source, templates, getSettings,
      isDraft: this.draft !== null,
      get saving() { return panel.saving; },
      aspects: this.aspects,
      edit: (fn) => this.edit(fn),
      history: (kind) => this.history(kind),
      requestClose: () => this.requestClose(),
      scheduleRender: () => this.scheduleRender(),
      addCleanup: (fn) => { this.cleanups.push(fn); },
      geometry: (b) => this.geometry(b),
    };
    const doc = source.doc;
    // A dimmed overlay with the dialog centred in it: over the note's pane when editing (every edit is
    // already in the note, so clicking outside simply closes), over the window for a new collage.
    this.overlay = doc.createElement("div");
    this.overlay.className = "patchwork-overlay";
    if (this.draft) {
      this.overlay.classList.add("is-draft");
      // A file dropped beside the dialog must not be opened by the window.
      this.overlay.addEventListener("dragover", (e) => e.preventDefault());
      this.overlay.addEventListener("drop", (e) => e.preventDefault());
      this.scope = new Scope();
      app.keymap.pushScope(this.scope);
    }
    this.overlay.addEventListener("mousedown", (e) => { if (e.target === this.overlay) { e.preventDefault(); this.requestClose(); } });
    this.el = doc.createElement("div");
    this.el.className = "patchwork-panel";
    this.el.tabIndex = -1;
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-modal", "true");
    this.nameEl = doc.createElement("span");
    this.nameEl.className = "patchwork-sr-only";
    this.nameEl.id = `patchwork-panel-name-${++panelCount}`;
    this.el.setAttribute("aria-labelledby", this.nameEl.id);
    this.body = doc.createElement("div");
    this.body.className = "patchwork-panel-body";
    this.el.append(this.nameEl, this.body);
    this.overlay.append(this.el);
    this.el.addEventListener("keydown", this.onKey);
    doc.addEventListener("paste", this.onPaste, true);
    this.el.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); });
    this.el.addEventListener("drop", (e) => this.handleFileDrop(e));
    doc.body.appendChild(this.overlay);
    this.place();
    if (typeof ResizeObserver !== "undefined") { this.ro = new ResizeObserver(() => this.place()); this.ro.observe(source.cover ?? doc.documentElement); }
    this.render();
    this.el.focus({ preventScroll: true });
  }

  /** Cover the note's pane, or the whole window. */
  private place(): void {
    const r = (this.source.cover ?? this.el.ownerDocument.documentElement).getBoundingClientRect();
    Object.assign(this.overlay.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  }

  /** Re-point the panel at another block in the same editor. */
  retarget(pos: number): void { if (this.note) this.note.pos = pos; this.selected = null; this.render(); }

  isFor(view: EditorView): boolean { return this.note?.view === view; }
  isClosed(): boolean { return this.closed; }

  /** Close if the note being edited is no longer the one on screen. */
  closeIfLeft(): void {
    if (this.closed || this.source.stillShown()) return;
    if (this.draft && !this.saving && this.draft.read().spans.length) new Notice(`The new ${this.draft.read().kind} was discarded: its note was closed.`);
    this.close();
  }

  /** Close at the user's request: a new block with images in it asks before it is thrown away. */
  private requestClose(): void {
    if (!this.draft) { this.close(); return; }
    if (this.saving || this.confirm) return;
    if (!this.draft.read().spans.length) { this.close(); return; }
    const modal = new Modal(this.app);
    this.confirm = modal;
    modal.titleEl.setText(`Discard this ${this.draft.read().kind}?`);
    modal.contentEl.createEl("p", { text: "It has not been inserted into the note." });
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
    if (this.note?.sameNote()) this.flush?.(); // never write into another note
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
    this.el.ownerDocument.removeEventListener("paste", this.onPaste, true);
    this.ro?.disconnect();
    this.overlay.remove();
    if (this.scope) this.app.keymap.popScope(this.scope);
    if (this.raf) window.cancelAnimationFrame(this.raf);
    this.source.dispose();
    if (this.draft?.stillShown()) this.draft.focusNote();
    this.onClosed();
  }

  private async insert(): Promise<void> {
    const draft = this.draft;
    if (!draft || this.saving || draft.read().spans.length < MIN_IMAGES) return;
    this.saving = true;
    this.render();
    const done = await draft.insert(() => { this.closeIfLeft(); return !this.closed; });
    this.saving = false;
    if (done) this.close();
    else this.render();
  }

  /** Redraw on the next frame (once, however many images report in). */
  private scheduleRender(): void {
    if (!this.raf) this.raf = window.requestAnimationFrame(() => { this.raf = 0; this.render(); });
  }

  /** Called for every editor update. */
  onUpdate(u: ViewUpdate): void {
    if (!this.note || u.view !== this.note.view || !u.docChanged) return;
    this.note.onUpdate(u);
    this.scheduleRender();
  }

  // --- reading the block ------------------------------------------------------------------

  private read(): Block | null { return this.source.read(); }

  /** Apply a rewrite of the block's text as one undo step. */
  private edit(fn: (text: string) => string): void {
    if (this.saving) return;
    this.source.edit(fn);
    // The note reports its own changes through onUpdate; a draft has nothing that would.
    if (this.draft) this.scheduleRender();
  }

  private history(kind: "undo" | "redo"): void {
    if (this.saving) return;
    this.source.history(kind);
    if (this.draft) this.scheduleRender();
  }

  // --- actions ----------------------------------------------------------------------------

  private swap(a: number, b: number): void {
    const keep = this.layoutLock();
    this.edit((t) => swapEmbeds(keep(t), a, b));
  }

  private move(a: number, b: number): void { this.edit((t) => moveEmbed(t, a, b)); }

  /**
   * A text rewrite that locks an Auto collage to what the dialog is showing now. It is applied in the
   * same edit as a swap or replace, so one undo reverses both.
   */
  private layoutLock(): (text: string) => string {
    const none = (text: string) => text;
    const b = this.read();
    if (!b || b.kind !== "collage" || b.templateId !== null) return none;
    const { template, aspect } = this.geometry(b);
    // Past a collage's ninth image the header cannot name a template for all of them.
    if (!template || aspect === null || template.count !== b.spans.length) return none;
    return (text) => pinLayout(text, template.id, aspect);
  }

  /** How many images a template holds, by id. */
  private countOf = (id: string) => this.templates.find((x) => x.id === id)?.count;

  private remove(i: number): void {
    const b = this.read();
    if (!b || (!this.draft && b.spans.length <= MIN_IMAGES)) { new Notice(`A ${b?.kind ?? "gallery"} needs at least ${MIN_IMAGES} images.`); return; }
    this.edit((t) => fitTemplateToCount(removeEmbed(t, i), this.countOf)); // one undo step, header included
    this.selected = null;
  }

  // --- adding and replacing images ----------------------------------------------------------

  /**
   * Put image embeds into the block as one undo step: replace the image at replaceIndex with the first
   * one (any others are appended), or append them all. A collage whose template no longer fits the
   * new count switches to Auto.
   */
  private applyEmbeds(embeds: string[], replaceIndex: number | null): void {
    const keep = replaceIndex !== null ? this.layoutLock() : (text: string) => text;
    this.edit((text) => {
      let out = keep(text);
      const queue = [...embeds];
      if (replaceIndex !== null && queue.length) out = replaceEmbed(out, replaceIndex, queue.shift()!);
      for (const embed of queue) out = appendEmbed(out, embed);
      return fitTemplateToCount(out, this.countOf);
    });
    this.selected = null;
  }

  /** Add or replace with images from disk, paste or drop. */
  private async addNewFiles(files: File[], replaceIndex: number | null): Promise<void> {
    if (this.saving) return;
    const images = files.filter(isImageFile);
    if (!images.length) { if (files.length) new Notice("Only image files can be added."); return; }
    const embeds = await this.source.takeFiles(images, () => { this.closeIfLeft(); return !this.closed; });
    if (embeds) this.applyEmbeds(embeds, replaceIndex);
  }

  /** Clicking a tray image replaces the selected slot, or adds to the end if none is selected. */
  private trayPick(file: TFile): void {
    const b = this.read();
    if (!b) return;
    this.applyEmbeds([this.source.linkFor(file)], this.selected);
  }

  private handlePaste(e: ClipboardEvent): void {
    const files = Array.from(e.clipboardData?.files ?? []).filter(isImageFile);
    if (!files.length) return; // plain text (e.g. into the search box) is left alone
    // A paste aimed somewhere else (another pane, say) is not ours.
    const target = e.target as Node;
    if (target !== this.el.ownerDocument.body && !this.el.contains(target)) return;
    e.preventDefault();
    e.stopPropagation();
    void this.addNewFiles(files, this.selected);
  }

  private handleFileDrop(e: DragEvent): void {
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (!files.length) return;
    e.preventDefault();
    const slot = (e.target as HTMLElement).closest?.<HTMLElement>("[data-slot]") ?? null;
    void this.addNewFiles(files, slot ? Number(slot.dataset.slot) : null);
  }

  /**
   * Turn a collage into an auto-gallery or the reverse. Blank lines are added where the new block
   * would otherwise merge with a neighbouring quote or paragraph.
   */
  private convert(b: Block): void {
    // A gallery would not display as one, so a draft is not turned into it (a block in the note still is).
    if (this.draft && b.kind === "collage" && !this.getSettings().enabled) { new Notice(GALLERIES_OFF); return; }
    if (this.draft) {
      this.edit(convertDraft);
      this.selected = null;
      return;
    }
    const note = this.note;
    if (!note) return;
    const { prev, next } = note.neighbours();
    const into = b.kind === "collage" ? "gallery" : "collage";
    const gallery = into === "gallery" ? collageToGallery(b.text) : null;
    if (into === "gallery" && !gallery) { new Notice("This collage has text between its images, so it can't become a gallery without losing it."); return; }
    const { pre, post } = convertPadding(into, prev, next);
    this.edit((t) => pre + (gallery ?? galleryToCollage(t)) + post);
    note.pos += pre.length; // the block now starts after any blank line added above it
    this.selected = null;
  }

  /**
   * Split this collage into several, with the given number of images in each, one after another.
   * The block is replaced in one edit, so it is one undo step.
   */
  private split(b: Block, sizes: number[]): void {
    const split = splitCollage(b.text, sizes);
    if (!split) { new Notice("This collage can't be split: it needs one image per line, with nothing else between the images."); return; }
    if (!this.note) return;
    this.edit(() => split + blankAfter(this.note!.neighbours().next));
    this.selected = null;
    new Notice(`Split into ${sizes.length} collages`);
  }

  /** Back from the Position view with nothing selected, so the next tap selects instead of swapping. */
  private leavePosition(): void {
    this.flush?.();
    this.mode = null;
    this.selected = null;
    this.render();
  }

  private tap(i: number): void {
    if (this.selected === null) this.selected = i;
    else if (this.selected === i) this.selected = null;
    else { const from = this.selected; this.selected = null; this.swap(from, i); }
    this.render();
  }

  /** A slot dropped on a collage cell (swap), or into a gallery gap (move there). */
  private drop(from: number, to: number, kind: Block["kind"], side: Side | undefined): void {
    this.selected = null;
    if (kind === "collage") { this.swap(from, to); return; }
    const count = this.read()?.spans.length ?? 0;
    const dest = moveToGap(from, gapOf(to, side), count);
    if (dest !== null) this.move(from, dest);
  }

  /** In a gallery every drag drops between pictures; a drop next to the dragged slot itself would change nothing. */
  private galleryDrops(b: Block): DragOptions["between"] {
    if (b.kind !== "gallery") return undefined;
    return {
      accepts: (item, target, side) => item.dataset.slot === undefined
        || moveToGap(Number(item.dataset.slot), gapOf(Number(target.dataset.slot), side), b.spans.length) !== null,
    };
  }

  /** A tray image added in gap `gap` as one undo step. */
  private insertAt(embed: string, gap: number): void {
    this.edit((text) => insertEmbed(text, gap, embed));
    this.selected = null;
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === "Tab" && !e.altKey && !e.metaKey && !e.ctrlKey) { this.keepFocusInside(e); return; }
    if (e.key === "Escape") {
      e.preventDefault(); e.stopPropagation();
      if (this.mode) { this.leavePosition(); } else this.requestClose();
      return;
    }
    // In a new collage, undo and redo must never reach the note behind it.
    const key = e.key.toLowerCase();
    if (this.draft && (e.metaKey || e.ctrlKey) && (key === "z" || key === "y")) {
      e.preventDefault(); e.stopPropagation();
      this.history(key === "y" || e.shiftKey ? "redo" : "undo");
      return;
    }
    if (e.altKey && this.selected !== null && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      const b = this.read();
      if (!b) return;
      const to = this.selected + (e.key === "ArrowLeft" ? -1 : 1);
      if (to < 0 || to >= b.spans.length) return;
      e.preventDefault();
      const from = this.selected;
      this.selected = to;
      if (b.kind === "collage") this.swap(from, to); else this.move(from, to);
    }
  };

  // --- drawing ----------------------------------------------------------------------------

  private render(): void {
    if (this.closed) return;
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
    const doc = this.el.ownerDocument;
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
    if (this.selected !== null && this.selected >= b.spans.length) this.selected = null;
    if (this.mode && this.mode.index >= b.spans.length) this.mode = null;
    if (this.mode) {
      const i = this.mode.index;
      const view = positionView(this.ctx, {
        block: b, index: i, cellAspect: cellAspectFor(this.ctx, b, i),
        leave: () => this.leavePosition(),
        setFlush: (fn) => { this.flush = fn; },
      });
      this.body.replaceChildren(...view.nodes);
      view.focus.focus({ preventScroll: true });
      return;
    }

    const head = doc.createElement("div");
    head.className = "patchwork-panel-head";
    const name = `${this.draft ? "New" : "Edit"} ${b.kind}`;
    this.nameEl.textContent = this.draft ? name : "Edit images";
    // The badge's icon and word carry the type; its tint only supports them. A new block is told apart by its
    // Insert and Cancel buttons, so the title needs no "New" or "Edit".
    const title = head.createDiv({ cls: "patchwork-panel-title" });
    const badge = title.createSpan({ cls: `patchwork-type-badge is-${b.kind}` });
    appendTypeIcon(badge, b.kind);
    badge.createSpan({ text: b.kind === "collage" ? "Collage" : "Gallery" });
    title.createSpan({ cls: "patchwork-panel-count", text: `${b.spans.length} image${b.spans.length === 1 ? "" : "s"}` });
    iconButton(head, "undo-2", "Undo", () => this.history("undo"));
    iconButton(head, "redo-2", "Redo", () => this.history("redo"));
    iconButton(head, "x", "Close", () => this.requestClose());

    const slots = { selected: this.selected, tap: (i: number) => this.tap(i), remove: (i: number) => { this.remove(i); this.render(); } };
    const schematic = (b.kind === "collage" ? collageSchematic : gallerySchematic)(this.ctx, b, slots);
    // Collage slots are dragged onto each other; gallery slots between each other. Tray images (wired
    // below) go onto a collage slot or between gallery slots the same way.
    this.cleanups.push(enableDrag({
      container: schematic,
      scope: this.el,
      itemSelector: "[data-slot]",
      dropSelector: "[data-slot]",
      between: this.galleryDrops(b),
      onTap: (el) => this.tap(Number(el.dataset.slot)),
      onDrop: (el, target, side) => this.drop(Number(el.dataset.slot), Number(target.dataset.slot), b.kind, side),
    }));

    const actions = doc.createElement("div");
    actions.className = "patchwork-panel-actions";
    if (this.selected !== null) {
      const i = this.selected;
      imageActions(actions, this.ctx, {
        block: b, index: i,
        position: () => { this.mode = { index: i }; this.render(); },
        replaceInput: this.fileInput(false, (files) => void this.addNewFiles(files, i)),
        split: () => this.split(b, [i, b.spans.length - i]),
        remove: () => this.remove(i),
      });
    } else if (this.draft && b.spans.length < MIN_IMAGES) {
      actions.createSpan({ cls: "patchwork-panel-hint", text: b.spans.length ? `Add one more image to insert the ${b.kind}.` : `Add at least ${MIN_IMAGES} images to make a ${b.kind}.` });
    } else {
      actions.createSpan({ cls: "patchwork-panel-hint", text: "Select an image to edit it. " + (b.kind === "collage" ? "Drag one onto another to swap them." : "Drag one between others to move it.") });
    }

    const main = doc.createElement("div");
    main.className = "patchwork-panel-main has-side";
    const left = main.createDiv({ cls: "patchwork-col" });
    left.append(schematic);
    const addInput = this.fileInput(true, (files) => void this.addNewFiles(files, null));

    const side = main.createDiv({ cls: "patchwork-col" });
    layoutControls(side, this.ctx, b, () => this.body.querySelector<HTMLElement>(".patchwork-schematic-grid"));
    buildTray(side, this.ctx, this.tray, {
      block: b, addInput, scope: this.el, between: this.galleryDrops(b),
      pick: (f) => this.trayPick(f),
      // A collage cell is replaced; in a gallery the image goes into the gap the marker showed.
      dropOnSlot: (f, i, side) => {
        if (b.kind === "gallery") this.insertAt(this.source.linkFor(f), gapOf(i, side));
        else this.applyEmbeds([this.source.linkFor(f)], i);
      },
    });
    side.append(addInput);
    const footer = doc.createElement("div");
    footer.className = "patchwork-panel-footer";
    footer.append(actions);
    const block = footer.createDiv({ cls: "patchwork-footer-block" });
    const target = b.kind === "collage" ? "gallery" : "collage";
    const conv = block.createEl("button", { cls: "patchwork-convert-btn" });
    appendTypeIcon(conv, target);
    conv.createSpan({ text: `Convert to ${target}` });
    conv.disabled = this.saving;
    conv.title = b.kind === "gallery"
      ? "Turn this gallery into a collage with an automatic layout"
      : this.draft ? "Make this a gallery instead" : "Turn this collage into an auto-gallery (the callout title, if any, is dropped)";
    conv.addEventListener("click", () => this.convert(b));
    if (this.draft) {
      const cancel = block.createEl("button", { text: "Cancel" });
      cancel.disabled = this.saving;
      cancel.addEventListener("click", () => this.requestClose());
      const insert = block.createEl("button", { text: this.saving ? "Saving…" : "Insert", cls: "mod-cta patchwork-insert" });
      insert.disabled = this.saving || b.spans.length < MIN_IMAGES;
      insert.addEventListener("click", () => void this.insert());
    } else {
      const done = block.createEl("button", { text: "Done", cls: "mod-cta" });
      done.addEventListener("click", () => this.close());
    }
    this.replaceKeepingFocus(head, main, footer);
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

  /** Redraw without dropping keyboard focus, which Escape and the other shortcuts depend on. */
  private replaceKeepingFocus(...nodes: HTMLElement[]): void {
    const was = this.el.ownerDocument.activeElement as HTMLElement | null;
    const inside = !!was && this.body.contains(was);
    this.body.replaceChildren(...nodes);
    if (!inside) return;
    let selector: string | null = null;
    // A moved image stays focused: Alt+arrow changes which slot is selected.
    if (was.dataset.slot !== undefined) selector = `[data-slot="${this.selected ?? was.dataset.slot}"]`;
    // A tray image's name changes once it is used ("… (already used)"): find it by its place.
    else if (was.dataset.tile !== undefined) selector = `[data-tile="${this.tray.focus}"]`;
    else if (was.getAttribute("aria-label")) selector = `[aria-label="${CSS.escape(was.getAttribute("aria-label")!)}"]`;
    else if (was.classList.length) selector = `.${CSS.escape(was.classList[0])}`;
    const next = selector ? this.body.querySelector<HTMLElement>(selector) : null;
    (next ?? this.el).focus({ preventScroll: true });
  }

  private fileInput(multiple: boolean, onFiles: (files: File[]) => void): HTMLInputElement {
    const input = this.el.ownerDocument.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = multiple;
    input.className = "patchwork-hidden";
    input.addEventListener("change", () => { onFiles(Array.from(input.files ?? [])); input.value = ""; });
    return input;
  }

  /** The collage's layout, worked out exactly as the page does (collageGeometry). */
  private geometry(b: Block): CollageGeometry {
    const aspects = b.spans.map((s) => this.aspects.get(s.embed.target));
    return collageGeometry(b.templateId, aspects, this.templates, b.overrides, this.getSettings().collageHeight);
  }
}

const GALLERIES_OFF = 'Galleries are turned off, so these images would not show as one. Turn on "Lay out consecutive images" in Patchwork\'s settings.';

/** Owns the single open panel. */
export class EditPanelController {
  private panel: EditPanel | null = null;
  constructor(private app: App, private getTemplates: () => Template[], private getSettings: () => PatchworkSettings) {}

  open(view: EditorView, pos: number): void {
    if (this.panel?.isFor(view)) { this.panel.retarget(pos); return; }
    this.panel?.close();
    this.panel = null;
    this.show(new NoteSource(this.app, view, pos, this.getSettings));
  }

  /** A new collage or gallery at the cursor (or in place of the selected images). */
  openDraft(editor: Editor, view: MarkdownView, kind: Block["kind"]): void {
    if (kind === "gallery" && !this.getSettings().enabled) { new Notice(GALLERIES_OFF); return; }
    this.panel?.close();
    this.show(new DraftSource(this.app, editor, view, kind));
  }

  private show(source: PanelSource): void {
    const panel = new EditPanel(this.app, source, this.getTemplates(), this.getSettings, () => { this.panel = null; });
    // It can close itself while opening (no block to edit); a dead panel must not be kept.
    if (!panel.isClosed()) this.panel = panel;
  }

  onUpdate(u: ViewUpdate): void { this.panel?.onUpdate(u); }
  closeIfLeft(): void { this.panel?.closeIfLeft(); }
  close(): void { this.panel?.close(); }
}
