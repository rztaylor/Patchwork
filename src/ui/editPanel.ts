// The floating editor panel for one gallery or collage, or for a new one. It never owns state about
// the block: every action rewrites the block's text through its source (the note, or a draft), and the
// panel redraws from that text afterwards.
import { App, Editor, MarkdownView, Modal, Notice, Scope, TFile, prepareFuzzySearch, setIcon } from "obsidian";
import { EditorView, ViewUpdate } from "@codemirror/view";
import { convertDraft } from "../core/draft";
import { dragPosition, focusToPosition, formatFocus, positionToFocus, type Point } from "../core/focus";
import { appendEmbed, insertEmbed, moveToGap, collageToGallery, fitTemplateToCount, galleryToCollage, moveEmbed, removeEmbed, replaceEmbed, setCaptionOnEmbed, setParamOnEmbed, splitCollage, removeStrayCollageHeaders, pinLayout, swapEmbeds, withTemplateId, withOverride, withChoice, fitLayoutShape, useLayoutShape } from "../core/edit";
import { shownCaption } from "../core/caption";
import { noteGalleryOverrides, withNoteGallery } from "../core/noteSettings";
import { choiceField, COLLAGE_CAPTION_CHOICES } from "./choiceField";
import { isImageFile } from "../core/files";
import { gridStep, groupAfterAnchor, pictureName } from "../core/keyboard";
import { moveTab, tabStops } from "./focusTrap";
import { CROP_PRESETS, cropAspect, cropChoice, isImageTarget, type CropRatio } from "../core/params";
import { layoutGalleryRows } from "../core/rows";
import { addCellCaption, mountRows, type Mounted } from "../gallery/layout";
import { bestAspect, cellAspects, collageAspect, layoutFit, parseAspect, resolveTemplate, type Template } from "../core/templates";
import { SETTING_RANGES, type PatchworkSettings } from "../core/settings";
import { DraftSource } from "./draftSource";
import { enableDrag, type DragOptions, type Side } from "./dragSwap";
import { NoteSource, type Block, type PanelSource } from "./panelSource";
import { settingSlider } from "./settingSlider";
import { renderTemplateGrid } from "./templatePicker";
import { appendTypeIcon } from "./typeIcons";

const LETTERS = "abcdefghi";
const MIN_IMAGES = 2;
const TRAY_LIMIT = 60;
let panelCount = 0;

type TrayFilter = "all" | "note" | "folder";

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
  private trayQuery = "";
  private trayFilter: TrayFilter = "all";
  private trayList: TFile[] = [];
  /** The tray image that Tab lands on; arrow keys move it (one Tab stop for the whole tray). */
  private trayFocus = 0;
  /** The dialog's name for assistive technology, kept out of aria-label so Obsidian shows no tooltip for it. */
  private nameEl: HTMLElement;
  private onPaste = (e: ClipboardEvent) => this.handlePaste(e);
  private aspects = new Map<string, number>();
  private raf = 0;
  private closed = false;
  /** Saves a keyboard nudge that is still waiting to be written. */
  private flush: (() => void) | null = null;
  constructor(
    private app: App,
    private source: PanelSource,
    private templates: Template[],
    private getSettings: () => PatchworkSettings,
    private onClosed: () => void,
  ) {
    this.note = source instanceof NoteSource ? source : null;
    this.draft = source instanceof DraftSource ? source : null;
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
    const aspects = b.spans.map((s) => this.aspects.get(s.embed.target) ?? 1.5);
    const { template, aspect } = resolveTemplate(null, aspects, this.templates);
    // Past a collage's ninth image the header cannot name a template for all of them.
    if (!template || aspect === null || template.count !== b.spans.length) return none;
    return (text) => pinLayout(text, template.id, aspect);
  }

  /**
   * The "Shape" menu for a gallery image: its own shape, or one of a few fixed crops (`pw:crop`).
   * A ratio written by hand that is not on the list is shown as custom and kept until another is picked.
   */
  private shapeSelect(row: HTMLElement, i: number, crop: CropRatio | undefined): void {
    const label = row.createEl("label", { cls: "patchwork-shape" });
    label.createSpan({ text: "Shape" });
    const select = label.createEl("select", { cls: "dropdown" });
    select.title = "Crop this picture to a fixed shape in the gallery. The lightbox still shows all of it.";
    select.createEl("option", { value: "", text: "Original" });
    const chosen = cropChoice(crop);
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
    select.addEventListener("change", () => {
      const next = select.value || null;
      this.edit((t) => setParamOnEmbed(t, i, "crop", next));
    });
  }

  private remove(i: number): void {
    const b = this.read();
    if (!b || (!this.draft && b.spans.length <= MIN_IMAGES)) { new Notice(`A ${b?.kind ?? "gallery"} needs at least ${MIN_IMAGES} images.`); return; }
    const countOf = (id: string) => this.templates.find((x) => x.id === id)?.count;
    this.edit((t) => fitTemplateToCount(removeEmbed(t, i), countOf)); // one undo step, header included
    this.selected = null;
  }

  // --- adding and replacing images ----------------------------------------------------------

  /**
   * Put image embeds into the block as one undo step: replace the image at replaceIndex with the first
   * one (any others are appended), or append them all. A collage whose template no longer fits the
   * new count switches to Auto.
   */
  private applyEmbeds(embeds: string[], replaceIndex: number | null): void {
    const countOf = (id: string) => this.templates.find((x) => x.id === id)?.count;
    const keep = replaceIndex !== null ? this.layoutLock() : (text: string) => text;
    this.edit((text) => {
      let out = keep(text);
      const queue = [...embeds];
      if (replaceIndex !== null && queue.length) out = replaceEmbed(out, replaceIndex, queue.shift()!);
      for (const embed of queue) out = appendEmbed(out, embed);
      return fitTemplateToCount(out, countOf);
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

  private setLayout(id: string | null): void { this.edit((t) => withTemplateId(t, id)); }

  /** Where this collage's captions show: its own choice (`pw:captions`, as the gear popover sets) or the default. */
  private captionControls(parent: HTMLElement, b: Block): void {
    const own = b.overrides.captions;
    choiceField(parent, {
      label: "Captions", choices: COLLAGE_CAPTION_CHOICES, value: own ?? this.getSettings().collageCaptions, key: "captions",
      overridden: own !== undefined,
      onPick: (v) => this.edit((t) => withChoice(t, "captions", v)),
      onReset: () => this.edit((t) => withChoice(t, "captions", null)),
    });
  }

  /**
   * Under the layout strip: the collage's height (the same `pw:height` the gear popover sets) and, for a
   * layout picked by hand, "Fit to pictures", which gives it the shape Auto would choose for it.
   */
  private shapeControls(parent: HTMLElement, b: Block, chosen: Template | null): void {
    const defaultHeight = this.getSettings().collageHeight;
    const own = b.overrides.height;
    const aspects = b.spans.map((s) => this.aspects.get(s.embed.target) ?? 1.5);
    const r = resolveTemplate(b.templateId, aspects, this.templates, b.overrides.aspect);
    const base = collageAspect(r, 1);
    // While dragging only the preview changes; letting go writes the note (one undo step).
    const preview = (v: number) => {
      const grid = this.body.querySelector<HTMLElement>(".patchwork-schematic-grid");
      if (!grid || !base) return;
      grid.style.aspectRatio = String(base / v);
      grid.style.setProperty("--patchwork-shape", String(base / v));
    };
    settingSlider(parent, {
      label: "Height", range: SETTING_RANGES.collageHeight, value: own ?? defaultHeight,
      overridden: own !== undefined, ariaLabel: "Collage height",
      onInput: preview,
      onChange: (v) => this.edit((t) => withOverride(t, "height", v)),
      onReset: () => this.edit((t) => withOverride(t, "height", null)),
    });
    if (!chosen || !base) return;
    // Fit sets the layout's shape; Height then scales whatever shape it has, as it does for Auto.
    const fit = bestAspect(aspects, chosen).aspect;
    const kept = b.overrides.aspect;
    const state = layoutFit(kept, parseAspect(chosen.aspect) ?? base, fit);
    const row = parent.createDiv({ cls: "patchwork-fit-row" });
    if (state === "fitted") {
      const status = row.createSpan({ cls: "patchwork-fit-state" });
      setIcon(status.createSpan({ cls: "patchwork-fit-icon" }), "check");
      status.createSpan({ text: "Fitted to pictures" });
      status.title = "This layout has the shape that crops these pictures least. Height adjusts from this shape.";
    } else {
      const btn = row.createEl("button", { cls: "patchwork-fit-btn" });
      setIcon(btn.createSpan({ cls: "patchwork-fit-icon" }), "scan");
      btn.createSpan({ text: "Fit to pictures" });
      btn.disabled = state === "best" || this.saving;
      btn.title = state === "best"
        ? "This layout's own shape already crops these pictures least"
        : "Give this layout the shape that crops these pictures least (height goes back to 1)";
      btn.addEventListener("click", () => this.edit((t) => fitLayoutShape(t, fit, defaultHeight)));
    }
    if (kept !== undefined) {
      const back = row.createEl("button", { cls: "patchwork-fit-undo", text: "Use layout's shape" });
      back.disabled = this.saving;
      back.title = "Go back to the shape this layout was designed with (height stays as it is)";
      back.addEventListener("click", () => this.edit(useLayoutShape));
    }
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
    if (b.kind === "collage") {
      const gallery = collageToGallery(b.text);
      if (!gallery) { new Notice("This collage has text between its images, so it can't become a gallery without losing it."); return; }
      const post = next !== undefined && next.trim() ? "\n" : "";
      // Text directly above would otherwise take the images into its paragraph.
      const pre = prev !== undefined && prev.trim() ? "\n" : "";
      this.edit(() => pre + gallery + post);
      note.pos += pre.length;
    } else {
      const pre = prev !== undefined && /^\s*>/.test(prev) ? "\n" : "";
      const post = next !== undefined && next.trim() ? "\n" : "";
      this.edit((t) => pre + galleryToCollage(t) + post);
      note.pos += pre.length; // the block now starts after the blank line we added
    }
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
    const { next } = this.note.neighbours();
    const post = next !== undefined && next.trim() ? "\n" : "";
    this.edit(() => split + post);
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
    if (this.mode) { this.renderPositionView(b, this.mode.index); return; }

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
    const btn = (icon: string, label: string, fn: () => void) => {
      const x = head.createEl("button", { cls: "patchwork-tb-btn" });
      x.type = "button";
      x.setAttribute("aria-label", label);
      x.title = label;
      setIcon(x, icon);
      x.addEventListener("click", fn);
    };
    btn("undo-2", "Undo", () => this.history("undo"));
    btn("redo-2", "Redo", () => this.history("redo"));
    btn("x", "Close", () => this.requestClose());

    const schematic = b.kind === "collage" ? this.collageSchematic(b) : this.gallerySchematic(b);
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
      const row = actions.createDiv({ cls: "patchwork-actions-row" });
      row.createSpan({ cls: "patchwork-actions-label", text: "Image actions:" });
      const textBtn = (label: string, title: string, onClick: () => void, opts: { disabled?: boolean; cls?: string; parent?: HTMLElement } = {}) => {
        const btn = (opts.parent ?? row).createEl("button", { text: label, cls: opts.cls });
        btn.type = "button";
        btn.disabled = !!opts.disabled;
        btn.title = title;
        btn.addEventListener("click", onClick);
      };
      const crop = b.spans[i].embed.params.crop;
      if (b.kind === "gallery") this.shapeSelect(row, i, crop);
      // Gallery rows show whole pictures, so only an image given a shape has something to position.
      if (b.kind === "collage" || crop) {
        textBtn("Position", "Choose which part of the picture stays visible when it is cropped",
          () => { this.mode = { index: i }; this.render(); });
      }
      const replaceInput = this.fileInput(false, (files) => void this.addNewFiles(files, i));
      textBtn("Replace…", "Pick an image from your computer or phone to replace this one. You can also paste an image.",
        () => replaceInput.click());
      row.append(replaceInput);
      // A new collage is inserted as one block, so it is not split.
      if (b.kind === "collage" && !this.draft) {
        const n = b.spans.length;
        textBtn("Split here", i < 1
          ? "This is the first image, so there is nothing before it to split from"
          : "Move this image and the ones after it into a new collage below this one",
          () => this.split(b, [i, n - i]), { disabled: i < 1 });
      }
      const tooFew = !this.draft && b.spans.length <= MIN_IMAGES;
      // The divider and Remove wrap together on narrow screens.
      const end = row.createSpan({ cls: "patchwork-actions-end" });
      end.createSpan({ cls: "patchwork-actions-divider" });
      textBtn("Remove", tooFew ? `Needs at least ${MIN_IMAGES} images` : this.draft ? `Take out of this ${b.kind}` : "Remove from this note (the file stays in your vault)",
        () => this.remove(i), { disabled: tooFew, cls: "patchwork-remove-btn", parent: end });
      // Caption: saved when you press Enter or leave the field.
      const capRow = actions.createDiv({ cls: "patchwork-actions-row" });
      const cap = capRow.createEl("input", { type: "text", placeholder: `Caption for image ${i + 1} (shown in the lightbox)` });
      cap.addClass("patchwork-caption");
      cap.setAttribute("aria-label", `Caption for image ${i + 1}`);
      cap.value = b.spans[i].embed.params.caption ?? "";
      const saveCaption = () => {
        const next = cap.value.trim();
        if (next === (b.spans[i].embed.params.caption ?? "")) return;
        this.edit((t) => setCaptionOnEmbed(t, i, next || null));
      };
      cap.addEventListener("change", saveCaption);
      // Tab goes on to the panel, which keeps focus inside it; other keys stay in the field.
      cap.addEventListener("keydown", (e) => { if (e.key !== "Tab") e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); saveCaption(); } if (e.key === "Escape") { cap.value = b.spans[i].embed.params.caption ?? ""; } });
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
    if (b.kind === "collage") {
      const pool = this.templates.filter((t) => t.count === b.spans.length);
      if (b.spans.length < MIN_IMAGES) {
        side.createEl("h4", { text: "Layout" });
        side.createDiv({ cls: "patchwork-panel-hint", text: `Add at least ${MIN_IMAGES} images to choose a layout.` });
      } else if (pool.length) {
        side.createEl("h4", { text: "Layout" });
        const strip = side.createDiv();
        const chosen = b.templateId === null ? null : pool.some((t) => t.id === b.templateId) ? b.templateId : "";
        renderTemplateGrid(strip, pool, { selectedId: chosen, showAuto: true, onPick: (id) => this.setLayout(id) });
        this.shapeControls(side, b, chosen ? pool.find((t) => t.id === chosen)! : null);
      }
      if (b.spans.length) this.captionControls(side, b);
    }
    // A new gallery has nothing to say about layout.
    if (b.kind === "gallery" && !this.draft) {
      side.createEl("h4", { text: "Layout" });
      side.createDiv({ cls: "patchwork-panel-hint", text: "Galleries arrange themselves. Convert to a collage to choose a layout." });
    }
    this.buildTray(side, b, addInput);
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
    else if (was.dataset.tile !== undefined) selector = `[data-tile="${this.trayFocus}"]`;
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

  /** The vault's images, narrowed by the tray's filter and search. */
  private trayFiles(): TFile[] {
    const sourcePath = this.source.sourcePath();
    let files = this.app.vault.getFiles().filter((f) => isImageTarget(f.path));
    if (this.trayFilter === "note") {
      const used = this.app.metadataCache.resolvedLinks[sourcePath] ?? {};
      files = files.filter((f) => used[f.path]);
    } else if (this.trayFilter === "folder") {
      const dir = sourcePath.includes("/") ? sourcePath.slice(0, sourcePath.lastIndexOf("/")) : "";
      files = files.filter((f) => (f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "") === dir);
    }
    const q = this.trayQuery.trim();
    if (q) {
      const match = prepareFuzzySearch(q);
      return files
        .map((f) => ({ f, r: match(f.path) }))
        .filter((x) => x.r)
        .sort((a, c) => c.r!.score - a.r!.score)
        .map((x) => x.f);
    }
    return files.sort((a, c) => c.stat.mtime - a.stat.mtime);
  }

  /** Vault images you can click to add (or to replace the selected image), or drag onto a slot. */
  private buildTray(parent: HTMLElement, b: Block, addInput: HTMLInputElement): void {
    parent.createEl("h4", { text: "Images" });
    const tools = parent.createDiv({ cls: "patchwork-tray-tools" });
    const device = tools.createEl("button", { text: "Add from your device…" });
    device.addEventListener("click", () => addInput.click());
    const chips = tools.createDiv({ cls: "patchwork-chips" });
    const chip = (f: TrayFilter, label: string) => {
      const c = chips.createEl("button", { text: label, cls: "patchwork-chip" });
      c.setAttribute("aria-pressed", String(this.trayFilter === f));
      if (this.trayFilter === f) c.addClass("is-selected");
      c.addEventListener("click", () => {
        this.trayFilter = f;
        this.trayFocus = 0;
        chips.querySelectorAll("button").forEach((x) => { x.removeClass("is-selected"); x.setAttribute("aria-pressed", "false"); });
        c.addClass("is-selected");
        c.setAttribute("aria-pressed", "true");
        fill();
      });
    };
    chip("all", "All");
    chip("note", "In this note");
    chip("folder", "This folder");
    const search = parent.createEl("input", { type: "search", placeholder: "Search images" });
    search.addClass("patchwork-search");
    search.setAttribute("aria-label", "Search images");
    search.value = this.trayQuery;
    search.addEventListener("input", () => { this.trayQuery = search.value; this.trayFocus = 0; fill(); });
    const grid = parent.createDiv({ cls: "patchwork-tray-grid" });
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "Images in your vault (arrow keys move between them)");
    // One Tab stop for the whole tray; arrow keys, Home and End move between its images.
    grid.addEventListener("keydown", (e) => {
      const tiles = Array.from(grid.querySelectorAll<HTMLElement>("[data-tile]"));
      const at = tiles.indexOf(e.target as HTMLElement);
      if (at < 0 || e.altKey || e.metaKey || e.ctrlKey) return;
      const top = tiles[0].offsetTop;
      const cols = tiles.filter((t) => t.offsetTop === top).length;
      const to = gridStep(at, e.key, tiles.length, cols);
      if (to === null) return;
      e.preventDefault();
      e.stopPropagation();
      tiles[to].focus();
    });
    grid.addEventListener("focusin", (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>("[data-tile]");
      if (!t) return;
      this.trayFocus = Number(t.dataset.tile);
      grid.querySelectorAll<HTMLElement>("[data-tile]").forEach((x) => { x.tabIndex = x === t ? 0 : -1; });
    });

    const fill = () => {
      grid.replaceChildren();
      const all = this.trayFiles();
      this.trayList = all.slice(0, TRAY_LIMIT);
      if (!this.trayList.length) { grid.createDiv({ cls: "patchwork-empty", text: "No images found." }); return; }
      const used = new Set(b.spans.map((s) => this.source.fileFor(s)?.path));
      this.trayList.forEach((f, i) => {
        const t = grid.createEl("button", { cls: "patchwork-imgtile" });
        t.type = "button";
        t.dataset.tile = String(i);
        t.tabIndex = i === Math.min(this.trayFocus, this.trayList.length - 1) ? 0 : -1;
        const inUse = used.has(f.path);
        t.setAttribute("aria-label", inUse ? `${f.name} (already used)` : f.name);
        if (inUse) {
          t.addClass("is-used");
          setIcon(t.createSpan({ cls: "patchwork-used-mark" }), "check");
        }
        const img = t.createEl("img");
        img.loading = "lazy"; img.alt = "";
        img.src = this.app.vault.getResourcePath(f);
        t.createSpan({ cls: "patchwork-imgname", text: f.name });
        // Mouse and touch go through the pointer handler below; a click with no pointer (keyboard
        // Enter or Space, or assistive technology) adds the image directly.
        t.addEventListener("click", (e) => { if (e.detail === 0) this.trayPick(f); });
      });
      if (all.length > this.trayList.length) grid.createDiv({ cls: "patchwork-empty", text: `Showing ${this.trayList.length} of ${all.length}. Type to narrow the list.` });
    };
    fill();

    this.cleanups.push(enableDrag({
      container: grid,
      scope: this.el,
      itemSelector: "[data-tile]",
      dropSelector: "[data-slot]",
      between: this.galleryDrops(b),
      onTap: (el) => { const f = this.trayList[Number(el.dataset.tile)]; if (f) this.trayPick(f); },
      onDrop: (el, target, side) => {
        const f = this.trayList[Number(el.dataset.tile)];
        if (!f || target.dataset.slot === undefined) return;
        const i = Number(target.dataset.slot);
        // A collage cell is replaced; in a gallery the image goes into the gap the marker showed.
        if (b.kind === "gallery") this.insertAt(this.source.linkFor(f), gapOf(i, side));
        else this.applyEmbeds([this.source.linkFor(f)], i);
      },
    }));
  }

  /** Shape (width / height) of image i's cell: its template cell in a collage, 3:2 for a gallery row. */
  private cellAspectFor(b: Block, i: number): number {
    if (b.kind !== "collage") {
      // A gallery tile's shape comes from the justified row it lands in: lay the rows out at the note's
      // real width with the real settings, and take this image's width over its row's height.
      const st = this.gallerySettings();
      const aspects = b.spans.map((sp) => cropAspect(sp.embed.params.crop) ?? this.aspects.get(sp.embed.target) ?? NaN);
      const rows = layoutGalleryRows(aspects, { width: this.source.pageWidth() || GALLERY_PREVIEW_WIDTH, gap: st.gap, maxPerRow: st.maxPerRow, rowHeight: st.rowHeight });
      for (const row of rows) {
        const k = row.indices.indexOf(i);
        if (k >= 0 && row.height > 0) return row.widths[k] / row.height;
      }
      return 1.5;
    }
    const aspects = b.spans.map((sp) => this.aspects.get(sp.embed.target) ?? 1.5);
    const r = resolveTemplate(b.templateId, aspects, this.templates, b.overrides.aspect);
    const shape = collageAspect(r, b.overrides.height ?? this.getSettings().collageHeight) ?? undefined;
    return r.template && i < r.template.count ? cellAspects(r.template, shape)[i] : 1.5;
  }

  /**
   * Drag the picture inside a frame the shape of its slot to choose what stays visible. The result
   * is stored as the focal point (the picture point at the frame's centre), so it still works if the
   * template, the image count or the window changes. One drag is one undo step.
   */
  private renderPositionView(b: Block, i: number): void {
    const doc = this.el.ownerDocument;
    const span = b.spans[i];
    const src = this.source.imageSrc(span);
    const ca = this.cellAspectFor(b, i);

    const head = doc.createElement("div");
    head.className = "patchwork-panel-head";
    const back = head.createEl("button", { cls: "patchwork-tb-btn" });
    back.type = "button"; back.title = "Back"; back.setAttribute("aria-label", "Back");
    setIcon(back, "arrow-left");
    back.addEventListener("click", () => { this.leavePosition(); });
    head.createDiv({ cls: "patchwork-panel-title", text: `Position image ${i + 1}` });
    const ico = (icon: string, label: string, fn: () => void) => {
      const x = head.createEl("button", { cls: "patchwork-tb-btn" });
      x.type = "button"; x.title = label; x.setAttribute("aria-label", label);
      setIcon(x, icon);
      x.addEventListener("click", fn);
    };
    ico("undo-2", "Undo", () => this.history("undo"));
    ico("redo-2", "Redo", () => this.history("redo"));
    ico("x", "Close", () => this.requestClose());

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
    const ia = () => img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : this.aspects.get(span.embed.target) ?? NaN;
    const show = () => {
      img.style.objectPosition = `${pos.x}% ${pos.y}%`;
      const a = ia();
      if (!Number.isFinite(a)) { readout.setText(""); return; }
      const f = positionToFocus(pos, a, ca);
      readout.setText(`Focus point: ${Math.round(f.x)}% across, ${Math.round(f.y)}% down` + (current ? "" : " (centred)"));
    };
    const init = () => {
      const a = ia();
      if (Number.isFinite(a)) this.aspects.set(span.embed.target, a);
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
      this.edit((t) => setParamOnEmbed(t, i, "focus", next === "50,50" ? null : next));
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
      const o = overflow();
      pos = { x: dragPosition(start.p.x, e.clientX - start.x, o.x), y: dragPosition(start.p.y, e.clientY - start.y, o.y) };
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
      const o = overflow();
      pos = { x: o.x > 0 ? Math.min(100, Math.max(0, pos.x + dx)) : pos.x, y: o.y > 0 ? Math.min(100, Math.max(0, pos.y + dy)) : pos.y };
      show();
      window.clearTimeout(timer);
      const save = () => { window.clearTimeout(timer); this.flush = null; commit(); };
      this.flush = save;
      timer = window.setTimeout(save, 350);
    });
    this.cleanups.push(() => { window.clearTimeout(timer); this.flush = null; });

    const reset = () => { if (current) this.edit((t) => setParamOnEmbed(t, i, "focus", null)); else { pos = { x: 50, y: 50 }; show(); } };
    frame.addEventListener("dblclick", reset);

    const footer = doc.createElement("div");
    footer.className = "patchwork-panel-footer";
    const actions = footer.createDiv({ cls: "patchwork-panel-actions" });
    const resetBtn = actions.createEl("button", { text: "Reset to centre" });
    resetBtn.disabled = !current;
    resetBtn.addEventListener("click", reset);
    footer.createDiv({ cls: "patchwork-spacer" });
    const done = footer.createEl("button", { text: "Done", cls: "mod-cta" });
    done.addEventListener("click", () => { this.leavePosition(); });

    this.body.replaceChildren(head, main, footer);
    frame.focus({ preventScroll: true });
  }

  private slot(b: Block, i: number, cellAspect = 1): HTMLElement {
    const doc = this.el.ownerDocument;
    const s = doc.createElement("div");
    s.className = "patchwork-slot" + (this.selected === i ? " is-selected" : "");
    s.dataset.slot = String(i);
    s.tabIndex = 0;
    s.setAttribute("role", "button");
    const span0 = b.spans[i];
    s.setAttribute("aria-label", `Image ${i + 1}: ${span0.embed.params.caption ?? pictureName(null, span0.embed.target)}`);
    s.setAttribute("aria-pressed", String(this.selected === i));
    s.addEventListener("keydown", (e) => {
      if (e.target !== s || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault(); e.stopPropagation();
      this.tap(i);
    });
    const span = b.spans[i];
    const src = this.source.imageSrc(span);
    const img = doc.createElement("img");
    img.draggable = false;
    img.alt = "";
    if (src) img.src = src;
    // Show the crop this slot really gets: the focal point converted for the slot's shape.
    const focus = span.embed.params.focus;
    const place = () => {
      const ia = this.aspects.get(span.embed.target);
      if (focus && ia) {
        const pos = focusToPosition(focus, ia, cellAspect);
        img.style.objectPosition = `${pos.x}% ${pos.y}%`;
      }
    };
    img.addEventListener("load", () => {
      if (img.naturalWidth && img.naturalHeight) {
        const a = img.naturalWidth / img.naturalHeight;
        const known = this.aspects.get(span.embed.target);
        this.aspects.set(span.embed.target, a);
        place();
        // The layout was chosen from guessed shapes: redraw once the real shape is known, so it does not
        // jump later (for instance when an image is selected).
        if (known === undefined || Math.abs(known - a) > 1e-6) this.scheduleRender();
      }
    });
    place();
    s.append(img);
    s.createSpan({ cls: "patchwork-slot-num", text: String(i + 1) });
    const rm = s.createEl("button", { cls: "patchwork-slot-x" });
    rm.type = "button";
    rm.setAttribute("aria-label", `Remove image ${i + 1}`);
    rm.title = this.draft ? `Take out of this ${b.kind}` : "Remove from this note";
    setIcon(rm, "x");
    rm.addEventListener("click", (e) => { e.stopPropagation(); this.remove(i); this.render(); });
    return s;
  }

  private collageSchematic(b: Block): HTMLElement {
    const doc = this.el.ownerDocument;
    const aspects = b.spans.map((s) => this.aspects.get(s.embed.target) ?? 1.5);
    const r = resolveTemplate(b.templateId, aspects, this.templates, b.overrides.aspect);
    const wrap = doc.createElement("div");
    wrap.className = "patchwork-schematic";
    const t = r.template;
    if (this.draft && !b.spans.length) {
      wrap.append(this.emptyDraft());
      return wrap;
    }
    if (!t) {
      wrap.classList.add("is-strip");
      b.spans.forEach((_, i) => wrap.append(this.slot(b, i)));
      return wrap;
    }
    const grid = wrap.createDiv({ cls: "patchwork-schematic-grid" });
    // Same shape the page uses: Auto's chosen shape, or the template's own.
    const shape = collageAspect(r, b.overrides.height ?? this.getSettings().collageHeight) ?? undefined;
    grid.style.aspectRatio = shape ? String(shape) : t.aspect;
    // The CSS scales the preview down to fit the room it has; it needs the shape as a number.
    grid.style.setProperty("--patchwork-shape", String(shape ?? parseAspect(t.aspect)));
    grid.style.gridTemplateColumns = t.columns;
    grid.style.gridTemplateRows = t.rows;
    grid.style.gridTemplateAreas = t.areas.map((a) => `'${a}'`).join(" ");
    const cellAspect = cellAspects(t, shape);
    // The caption style the collage will have, so the preview shows it too.
    const overlay = (b.overrides.captions ?? this.getSettings().collageCaptions) === "overlay";
    grid.classList.toggle("patchwork-captions-overlay", overlay);
    for (let i = 0; i < t.count && i < b.spans.length; i++) {
      const s = this.slot(b, i, cellAspect[i]);
      s.style.gridArea = LETTERS[i];
      if (overlay) addCellCaption(s, shownCaption(b.spans[i].embed.params.caption));
      grid.append(s);
    }
    if (r.overflow.length) {
      const extra = wrap.createDiv({ cls: "patchwork-schematic-extra" });
      extra.createDiv({ cls: "patchwork-panel-hint", text: `A collage holds up to ${t.count} images. These ones are shown as a gallery after it${this.draft ? "." : "; select one and split before it to make a collage of the rest."}` });
      const row = extra.createDiv({ cls: "patchwork-schematic is-strip" });
      r.overflow.forEach((i) => row.append(this.slot(b, i)));
      // Slots in the extra row must also take part in dragging.
      wrap.append(extra);
    }
    return wrap;
  }

  private emptyDraft(): HTMLElement {
    const empty = this.el.ownerDocument.createElement("div");
    empty.className = "patchwork-draft-empty";
    empty.textContent = "Pick images from the list, add them from your device, or paste or drop them here.";
    return empty;
  }

  private gallerySchematic(b: Block): HTMLElement {
    const wrap = this.el.ownerDocument.createElement("div");
    wrap.className = "patchwork-schematic patchwork-gallery-preview";
    // The same justified rows as the page: lay them out at the note's real width, then scale the whole
    // thing down to fit this column, so tile shapes and crops match what the gallery will look like.
    const doc = this.el.ownerDocument;
    if (this.draft && !b.spans.length) {
      wrap.append(this.emptyDraft());
      return wrap;
    }
    const pageWidth = this.source.pageWidth() || GALLERY_PREVIEW_WIDTH;
    const inner = doc.createElement("div");
    inner.className = "patchwork-gallery-inner";
    inner.style.width = `${pageWidth}px`;
    const slots = b.spans.map((_, i) => this.slot(b, i));
    this.galleryMounted?.dispose();
    this.galleryMounted = mountRows(inner, {
      settings: this.gallerySettings(),
      cells: slots,
      getAspect: (i) => this.aspects.get(b.spans[i].embed.target) ?? NaN,
      getCrop: (i) => cropAspect(b.spans[i].embed.params.crop),
      getFocus: (i) => b.spans[i].embed.params.focus,
      getCaption: (i) => shownCaption(b.spans[i].embed.params.caption),
      initialWidth: pageWidth,
    });
    wrap.append(inner);
    const fit = () => {
      const w = wrap.clientWidth;
      if (w > 0) inner.style.setProperty("--patchwork-fit", String(Math.min(1, w / pageWidth)));
    };
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    this.cleanups.push(() => ro.disconnect());
    return wrap;
  }

  private galleryMounted?: Mounted;

  /** The settings this note's galleries use: the plugin's, with the note's own properties (gap, captions...). */
  private gallerySettings(): PatchworkSettings {
    const file = this.app.vault.getFileByPath(this.source.sourcePath());
    const fm = file ? this.app.metadataCache.getFileCache(file)?.frontmatter : undefined;
    return withNoteGallery(this.getSettings(), noteGalleryOverrides(fm));
  }
}

/** The gap a drop lands in: before slot i, or after it. */
function gapOf(i: number, side: Side | undefined): number { return side === "after" ? i + 1 : i; }

/** Fallback width for estimating gallery tile shapes when the editor has no measurable width. */
const GALLERY_PREVIEW_WIDTH = 700;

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
