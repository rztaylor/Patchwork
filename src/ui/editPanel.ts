// The floating editor panel for one gallery or collage. It never owns state about the block: every
// action is an editor transaction on the note's text, and the panel redraws from the note afterwards.
import { App, MarkdownView, Notice, TFile, prepareFuzzySearch, setIcon } from "obsidian";
import { EditorState } from "@codemirror/state";
import { EditorView, ViewUpdate } from "@codemirror/view";
import { readBlockLines, followBlock } from "../core/block";
import { ensureEmbed } from "../core/collage";
import { dragPosition, focusToPosition, formatFocus, positionToFocus, type Point } from "../core/focus";
import { appendEmbed, collageToGallery, fitTemplateToCount, galleryToCollage, moveEmbed, removeEmbed, replaceEmbed, setCaptionOnEmbed, setParamOnEmbed, splitCollage, removeStrayCollageHeaders, pinLayout, swapEmbeds, withTemplateId } from "../core/edit";
import { isImageFile, nameForNewImage } from "../core/files";
import { headerOverrides, type CollageOverrides } from "../core/overrides";
import { findEmbedSpans, isImageTarget, type EmbedSpan } from "../core/params";
import { layoutGalleryRows } from "../core/rows";
import { mountRows, type Mounted } from "../gallery/layout";
import { cellAspects, collageAspect, resolveTemplate, type Template } from "../core/templates";
import type { PatchworkSettings } from "../core/settings";
import { discardImages, saveNewImage } from "./attachments";
import { enableDrag } from "./dragSwap";
import { renderTemplateGrid } from "./templatePicker";

interface Block {
  kind: "collage" | "gallery";
  from: number;
  to: number;
  text: string;
  templateId: string | null;
  spans: EmbedSpan[];
  /** This collage's own setting overrides, from its header. */
  overrides: CollageOverrides;
}

const LETTERS = "abcdefghi";
const MIN_IMAGES = 2;
const TRAY_LIMIT = 60;

type TrayFilter = "all" | "note" | "folder";

export class EditPanel {
  private overlay: HTMLElement;
  private el: HTMLElement;
  private body: HTMLElement;
  private leaf: HTMLElement | null;
  private ro: ResizeObserver | null = null;
  private pos: number;
  private selected: number | null = null;
  private cleanups: (() => void)[] = [];
  private mode: { index: number } | null = null; // set while positioning one image
  private trayQuery = "";
  private trayFilter: TrayFilter = "all";
  private trayList: TFile[] = [];
  private onPaste = (e: ClipboardEvent) => this.handlePaste(e);
  private aspects = new Map<string, number>();
  private raf = 0;
  private closed = false;
  /** Saves a keyboard nudge that is still waiting to be written. */
  private flush: (() => void) | null = null;
  /** The note being edited. The same editor view is reused when its tab opens another note. */
  private file: TFile | null = null;

  constructor(
    private app: App,
    private view: EditorView,
    pos: number,
    private templates: Template[],
    private getSettings: () => PatchworkSettings,
    private onClosed: () => void,
  ) {
    this.pos = pos;
    this.file = this.noteFile();
    const doc = view.dom.ownerDocument;
    this.leaf = view.dom.closest<HTMLElement>(".workspace-leaf-content");
    // A dimmed overlay covering the note's pane, with the dialog centred in it. Every edit is
    // already applied to the note, so clicking outside simply closes the dialog.
    this.overlay = doc.createElement("div");
    this.overlay.className = "pthwk-overlay";
    this.overlay.addEventListener("mousedown", (e) => { if (e.target === this.overlay) this.close(); });
    this.el = doc.createElement("div");
    this.el.className = "pthwk-panel";
    this.el.tabIndex = -1;
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-modal", "true");
    this.el.setAttribute("aria-label", "Edit images");
    this.body = doc.createElement("div");
    this.body.className = "pthwk-panel-body";
    this.el.append(this.body);
    this.overlay.append(this.el);
    this.el.addEventListener("keydown", this.onKey);
    doc.addEventListener("paste", this.onPaste, true);
    this.el.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); });
    this.el.addEventListener("drop", (e) => this.handleFileDrop(e));
    doc.body.appendChild(this.overlay);
    this.place();
    if (this.leaf && typeof ResizeObserver !== "undefined") { this.ro = new ResizeObserver(() => this.place()); this.ro.observe(this.leaf); }
    this.render();
    this.el.focus({ preventScroll: true });
  }

  /** Cover the note's pane (or the whole window if it cannot be found). */
  private place(): void {
    const r = (this.leaf ?? this.el.ownerDocument.documentElement).getBoundingClientRect();
    Object.assign(this.overlay.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  }

  /** Re-point the panel at another block in the same editor. */
  retarget(pos: number): void { this.pos = pos; this.selected = null; this.render(); }

  isFor(view: EditorView): boolean { return this.view === view; }
  isClosed(): boolean { return this.closed; }

  /** Close if the note being edited is no longer the one on screen in our editor. */
  closeIfLeft(): void {
    if (!this.view.dom.isConnected || this.view.dom.offsetParent === null || this.noteFile() !== this.file) this.close();
  }

  private noteFile(): TFile | null {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const v = leaf.view as MarkdownView;
      if (v.containerEl.contains(this.view.dom)) return v.file;
    }
    return null;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.noteFile() === this.file) this.flush?.(); // never write into another note
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
    this.el.ownerDocument.removeEventListener("paste", this.onPaste, true);
    this.ro?.disconnect();
    this.overlay.remove();
    if (this.raf) cancelAnimationFrame(this.raf);
    this.onClosed();
  }

  /** Redraw on the next frame (once, however many images report in). */
  private scheduleRender(): void {
    if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); });
  }

  /** Called for every editor update: keep our position pinned to the block as text above it changes. */
  onUpdate(u: ViewUpdate): void {
    if (u.view !== this.view || !u.docChanged) return;
    this.pos = followBlock(u.startState.doc.toString(), this.pos, u.state.doc.toString(), u.changes.mapPos(this.pos, -1), this.getSettings().sameLine);
    if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); });
  }

  // --- reading the block ------------------------------------------------------------------

  private read(state: EditorState = this.view.state): Block | null {
    const doc = state.doc;
    const line = doc.lineAt(Math.min(this.pos, doc.length));
    const lines = doc.toString().split("\n");
    const r = readBlockLines(lines, line.number - 1, this.getSettings().sameLine);
    if (!r) return null;
    const from = doc.line(r.startLine + 1).from;
    const to = doc.line(r.endLine + 1).to;
    const text = doc.sliceString(from, to);
    return { kind: r.kind, from, to, text, templateId: r.templateId, spans: findEmbedSpans(text), overrides: r.kind === "collage" ? headerOverrides(text.split("\n")[0]) : {} };
  }

  /** Apply a rewrite of the block's text as one transaction (one undo step). */
  private edit(fn: (text: string) => string): void {
    const b = this.read();
    if (!b) return;
    const next = fn(b.text);
    if (next === b.text) return;
    this.view.dispatch({ changes: { from: b.from, to: b.to, insert: next }, userEvent: "input.patchwork" });
  }

  private sourcePath(): string {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const v = leaf.view as MarkdownView;
      if (v.containerEl.contains(this.view.dom)) return v.file?.path ?? "";
    }
    return "";
  }

  private fileFor(span: EmbedSpan): TFile | null {
    let name = span.embed.target;
    try { name = decodeURI(name); } catch { /* keep as written */ }
    const f = this.app.metadataCache.getFirstLinkpathDest(name, this.sourcePath());
    return f instanceof TFile ? f : null;
  }

  private history(kind: "undo" | "redo"): void {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const v = leaf.view as MarkdownView;
      if (v.containerEl.contains(this.view.dom)) { kind === "undo" ? v.editor.undo() : v.editor.redo(); return; }
    }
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

  private remove(i: number): void {
    const b = this.read();
    if (!b || b.spans.length <= MIN_IMAGES) { new Notice(`A ${b?.kind ?? "gallery"} needs at least ${MIN_IMAGES} images.`); return; }
    const countOf = (id: string) => this.templates.find((x) => x.id === id)?.count;
    this.edit((t) => fitTemplateToCount(removeEmbed(t, i), countOf)); // one undo step, header included
    this.selected = null;
  }

  // --- adding and replacing images ----------------------------------------------------------

  private linkFor(file: TFile): string {
    return ensureEmbed(this.app.fileManager.generateMarkdownLink(file, this.sourcePath()));
  }

  /**
   * Put vault files into the block as one undo step: replace the image at replaceIndex with the first
   * file (any others are appended), or append them all. A collage whose template no longer fits the
   * new count switches to Auto.
   */
  private applyFiles(files: TFile[], replaceIndex: number | null): void {
    const countOf = (id: string) => this.templates.find((x) => x.id === id)?.count;
    const keep = replaceIndex !== null ? this.layoutLock() : (text: string) => text;
    this.edit((text) => {
      let out = keep(text);
      const queue = [...files];
      if (replaceIndex !== null && queue.length) out = replaceEmbed(out, replaceIndex, this.linkFor(queue.shift()!));
      for (const f of queue) {
        out = appendEmbed(out, this.linkFor(f));
      }
      return fitTemplateToCount(out, countOf);
    });
    this.selected = null;
  }

  /** Save images from disk, paste or drop into the vault, then add or replace them in the block. */
  private async addNewFiles(files: File[], replaceIndex: number | null): Promise<void> {
    const images = files.filter(isImageFile);
    if (!images.length) { if (files.length) new Notice("Only image files can be added."); return; }
    const sourcePath = this.sourcePath();
    const now = new Date();
    const created: TFile[] = [];
    try {
      for (const f of images) created.push(await saveNewImage(this.app, nameForNewImage(f, now), f, sourcePath));
    } catch (err) {
      await discardImages(this.app, created);
      new Notice(`Could not save an image: ${(err as Error).message}`);
      return;
    }
    // Saving takes a moment: never edit if the editor was closed or the note changed meanwhile.
    if (!this.closed) this.closeIfLeft();
    if (this.closed) {
      await discardImages(this.app, created);
      new Notice("The image was not added: its note was closed.");
      return;
    }
    this.applyFiles(created, replaceIndex);
  }

  /** Clicking a tray image replaces the selected slot, or adds to the end if none is selected. */
  private trayPick(file: TFile): void {
    const b = this.read();
    if (!b) return;
    this.applyFiles([file], this.selected);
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
    const slot = (e.target as HTMLElement).closest?.("[data-slot]") as HTMLElement | null;
    void this.addNewFiles(files, slot ? Number(slot.dataset.slot) : null);
  }

  private setLayout(id: string | null): void { this.edit((t) => withTemplateId(t, id)); }

  /** Text of the line above / below the block, or undefined at the start / end of the note. */
  private neighbours(b: Block): { prev?: string; next?: string } {
    const doc = this.view.state.doc;
    const first = doc.lineAt(b.from).number;
    const last = doc.lineAt(b.to).number;
    return {
      prev: first > 1 ? doc.line(first - 1).text : undefined,
      next: last < doc.lines ? doc.line(last + 1).text : undefined,
    };
  }

  /**
   * Turn a collage into an auto-gallery or the reverse. Blank lines are added where the new block
   * would otherwise merge with a neighbouring quote or paragraph.
   */
  private convert(b: Block): void {
    const { prev, next } = this.neighbours(b);
    if (b.kind === "collage") {
      const gallery = collageToGallery(b.text);
      if (!gallery) { new Notice("This collage has text between its images, so it can't become a gallery without losing it."); return; }
      const post = next !== undefined && next.trim() ? "\n" : "";
      // Text directly above would otherwise take the images into its paragraph.
      const pre = prev !== undefined && prev.trim() ? "\n" : "";
      this.edit(() => pre + gallery + post);
      this.pos += pre.length;
    } else {
      const pre = prev !== undefined && /^\s*>/.test(prev) ? "\n" : "";
      const post = next !== undefined && next.trim() ? "\n" : "";
      this.edit((t) => pre + galleryToCollage(t) + post);
      this.pos += pre.length; // the block now starts after the blank line we added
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
    const { next } = this.neighbours(b);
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

  private drop(from: number, to: number, kind: Block["kind"]): void {
    this.selected = null;
    if (kind === "collage") this.swap(from, to);
    else this.move(from, to);
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault(); e.stopPropagation();
      if (this.mode) { this.leavePosition(); } else this.close();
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
    head.className = "pthwk-panel-head";
    const title = head.createDiv({ cls: "pthwk-panel-title", text: b.kind === "collage" ? "Edit collage" : "Edit gallery" });
    title.setText(`${b.kind === "collage" ? "Edit collage" : "Edit gallery"} · ${b.spans.length} images`);
    const btn = (icon: string, label: string, fn: () => void) => {
      const x = head.createEl("button", { cls: "pthwk-tb-btn" });
      x.type = "button";
      x.setAttribute("aria-label", label);
      x.title = label;
      setIcon(x, icon);
      x.addEventListener("click", fn);
    };
    btn("undo-2", "Undo", () => this.history("undo"));
    btn("redo-2", "Redo", () => this.history("redo"));
    btn("x", "Close", () => this.close());

    const schematic = b.kind === "collage" ? this.collageSchematic(b) : this.gallerySchematic(b);
    // Slots can be dragged onto each other; tray images (wired below) onto slots or the add tile.
    this.cleanups.push(enableDrag({
      container: schematic,
      scope: this.el,
      itemSelector: "[data-slot]",
      dropSelector: "[data-slot]",
      onTap: (el) => this.tap(Number(el.dataset.slot)),
      onDrop: (el, target) => this.drop(Number(el.dataset.slot), Number(target.dataset.slot), b.kind),
    }));

    const actions = doc.createElement("div");
    actions.className = "pthwk-panel-actions";
    if (this.selected !== null) {
      const i = this.selected;
      const row = actions.createDiv({ cls: "pthwk-actions-row" });
      row.createSpan({ cls: "pthwk-actions-label", text: "Image actions:" });
      const textBtn = (label: string, title: string, onClick: () => void, opts: { disabled?: boolean; cls?: string; parent?: HTMLElement } = {}) => {
        const btn = (opts.parent ?? row).createEl("button", { text: label, cls: opts.cls });
        btn.type = "button";
        btn.disabled = !!opts.disabled;
        btn.title = title;
        btn.addEventListener("click", onClick);
      };
      // Collages only: gallery rows show whole pictures, so there is normally nothing to position.
      if (b.kind === "collage") {
        textBtn("Position", "Choose which part of the picture stays visible when it is cropped",
          () => { this.mode = { index: i }; this.render(); });
      }
      const replaceInput = this.fileInput(false, (files) => void this.addNewFiles(files, i));
      textBtn("Replace…", "Pick an image from your computer or phone to replace this one. You can also paste an image.",
        () => replaceInput.click());
      row.append(replaceInput);
      if (b.kind === "collage") {
        const n = b.spans.length;
        textBtn("Split here", i < 1
          ? "This is the first image, so there is nothing before it to split from"
          : "Move this image and the ones after it into a new collage below this one",
          () => this.split(b, [i, n - i]), { disabled: i < 1 });
      }
      const tooFew = b.spans.length <= MIN_IMAGES;
      // The divider and Remove wrap together on narrow screens.
      const end = row.createSpan({ cls: "pthwk-actions-end" });
      end.createSpan({ cls: "pthwk-actions-divider" });
      textBtn("Remove", tooFew ? `Needs at least ${MIN_IMAGES} images` : "Remove from this note (the file stays in your vault)",
        () => this.remove(i), { disabled: tooFew, cls: "pthwk-remove-btn", parent: end });
      // Caption: saved when you press Enter or leave the field.
      const capRow = actions.createDiv({ cls: "pthwk-actions-row" });
      const cap = capRow.createEl("input", { type: "text", placeholder: `Caption for image ${i + 1} (shown in the lightbox)` });
      cap.addClass("pthwk-caption");
      cap.value = b.spans[i].embed.params.caption ?? "";
      const saveCaption = () => {
        const next = cap.value.trim();
        if (next === (b.spans[i].embed.params.caption ?? "")) return;
        this.edit((t) => setCaptionOnEmbed(t, i, next || null));
      };
      cap.addEventListener("change", saveCaption);
      cap.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); saveCaption(); } if (e.key === "Escape") { cap.value = b.spans[i].embed.params.caption ?? ""; } });
    } else {
      actions.createSpan({ cls: "pthwk-panel-hint", text: "Select an image to edit it. Drag one onto another to " + (b.kind === "collage" ? "swap them." : "move it.") });
    }

    const main = doc.createElement("div");
    main.className = "pthwk-panel-main has-side";
    const left = main.createDiv({ cls: "pthwk-col" });
    left.append(schematic);
    const addInput = this.fileInput(true, (files) => void this.addNewFiles(files, null));

    const side = main.createDiv({ cls: "pthwk-col" });
    if (b.kind === "collage") {
      const pool = this.templates.filter((t) => t.count === b.spans.length);
      if (pool.length) {
        side.createEl("h4", { text: "Layout" });
        const strip = side.createDiv();
        const chosen = b.templateId === null ? null : pool.some((t) => t.id === b.templateId) ? b.templateId : "";
        renderTemplateGrid(strip, pool, { selectedId: chosen, showAuto: true, onPick: (id) => this.setLayout(id) });
      }
    }
    if (b.kind === "gallery") {
      side.createEl("h4", { text: "Layout" });
      side.createDiv({ cls: "pthwk-panel-hint", text: "Galleries arrange themselves. Convert to a collage to choose a layout." });
    }
    this.buildTray(side, b, addInput);
    side.append(addInput);
    const footer = doc.createElement("div");
    footer.className = "pthwk-panel-footer";
    footer.append(actions);
    const block = footer.createDiv({ cls: "pthwk-footer-block" });
    const conv = block.createEl("button", { text: b.kind === "collage" ? "Convert to gallery" : "Convert to collage" });
    conv.title = b.kind === "collage"
      ? "Turn this collage into an auto-gallery (the callout title, if any, is dropped)"
      : "Turn this gallery into a collage with an automatic layout";
    conv.addEventListener("click", () => this.convert(b));
    const done = block.createEl("button", { text: "Done", cls: "mod-cta" });
    done.addEventListener("click", () => this.close());
    this.replaceKeepingFocus(head, main, footer);
  }

  /** Redraw without dropping keyboard focus, which Escape and the other shortcuts depend on. */
  private replaceKeepingFocus(...nodes: HTMLElement[]): void {
    const was = this.el.ownerDocument.activeElement as HTMLElement | null;
    const inside = !!was && this.body.contains(was);
    this.body.replaceChildren(...nodes);
    if (!inside) return;
    let selector: string | null = null;
    // A moved image stays focused: Alt+arrow changes which slot is selected.
    if (was!.dataset.slot !== undefined) selector = `[data-slot="${this.selected ?? was!.dataset.slot}"]`;
    else if (was!.getAttribute("aria-label")) selector = `[aria-label="${CSS.escape(was!.getAttribute("aria-label")!)}"]`;
    else if (was!.classList.length) selector = `.${CSS.escape(was!.classList[0])}`;
    const next = selector ? this.body.querySelector<HTMLElement>(selector) : null;
    (next ?? this.el).focus({ preventScroll: true });
  }

  private fileInput(multiple: boolean, onFiles: (files: File[]) => void): HTMLInputElement {
    const input = this.el.ownerDocument.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = multiple;
    input.className = "pthwk-hidden";
    input.addEventListener("change", () => { onFiles(Array.from(input.files ?? [])); input.value = ""; });
    return input;
  }

  /** The vault's images, narrowed by the tray's filter and search. */
  private trayFiles(): TFile[] {
    const sourcePath = this.sourcePath();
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
    const doc = this.el.ownerDocument;
    parent.createEl("h4", { text: "Images" });
    const tools = parent.createDiv({ cls: "pthwk-tray-tools" });
    const device = tools.createEl("button", { text: "Add from your device…" });
    device.addEventListener("click", () => addInput.click());
    const chips = tools.createDiv({ cls: "pthwk-chips" });
    const chip = (f: TrayFilter, label: string) => {
      const c = chips.createEl("button", { text: label, cls: "pthwk-chip" });
      c.setAttribute("aria-pressed", String(this.trayFilter === f));
      if (this.trayFilter === f) c.addClass("is-selected");
      c.addEventListener("click", () => { this.trayFilter = f; chips.querySelectorAll("button").forEach((x) => x.removeClass("is-selected")); c.addClass("is-selected"); fill(); });
    };
    chip("all", "All");
    chip("note", "In this note");
    chip("folder", "This folder");
    const search = parent.createEl("input", { type: "search", placeholder: "Search images" });
    search.addClass("pthwk-search");
    search.value = this.trayQuery;
    search.addEventListener("input", () => { this.trayQuery = search.value; fill(); });
    const grid = parent.createDiv({ cls: "pthwk-tray-grid" });

    const fill = () => {
      grid.replaceChildren();
      const all = this.trayFiles();
      this.trayList = all.slice(0, TRAY_LIMIT);
      if (!this.trayList.length) { grid.createDiv({ cls: "pthwk-empty", text: "No images found." }); return; }
      this.trayList.forEach((f, i) => {
        const t = grid.createEl("button", { cls: "pthwk-imgtile" });
        t.type = "button";
        t.dataset.tile = String(i);
        t.setAttribute("aria-label", f.name);
        const img = t.createEl("img");
        img.loading = "lazy"; img.alt = "";
        img.src = this.app.vault.getResourcePath(f);
        t.createSpan({ cls: "pthwk-imgname", text: f.name });
        // Mouse and touch go through the pointer handler below; a click with no pointer (keyboard
        // Enter or Space, or assistive technology) adds the image directly.
        t.addEventListener("click", (e) => { if (e.detail === 0) this.trayPick(f); });
      });
      if (all.length > this.trayList.length) grid.createDiv({ cls: "pthwk-empty", text: `Showing ${this.trayList.length} of ${all.length}. Type to narrow the list.` });
    };
    fill();

    this.cleanups.push(enableDrag({
      container: grid,
      scope: this.el,
      itemSelector: "[data-tile]",
      dropSelector: "[data-slot]",
      onTap: (el) => { const f = this.trayList[Number(el.dataset.tile)]; if (f) this.trayPick(f); },
      onDrop: (el, target) => {
        const f = this.trayList[Number(el.dataset.tile)];
        if (!f) return;
        if (target.dataset.slot !== undefined) this.applyFiles([f], Number(target.dataset.slot));
      },
    }));
  }

  /** Shape (width / height) of image i's cell: its template cell in a collage, 3:2 for a gallery row. */
  private cellAspectFor(b: Block, i: number): number {
    if (b.kind !== "collage") {
      // A gallery tile's shape comes from the justified row it lands in: lay the rows out at the note's
      // real width with the real settings, and take this image's width over its row's height.
      const st = this.getSettings();
      const aspects = b.spans.map((sp) => this.aspects.get(sp.embed.target) ?? NaN);
      const rows = layoutGalleryRows(aspects, { width: this.view.contentDOM.clientWidth || GALLERY_PREVIEW_WIDTH, gap: st.gap, maxPerRow: st.maxPerRow });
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
    const file = this.fileFor(span);
    const ca = this.cellAspectFor(b, i);

    const head = doc.createElement("div");
    head.className = "pthwk-panel-head";
    const back = head.createEl("button", { cls: "pthwk-tb-btn" });
    back.type = "button"; back.title = "Back"; back.setAttribute("aria-label", "Back");
    setIcon(back, "arrow-left");
    back.addEventListener("click", () => { this.leavePosition(); });
    head.createDiv({ cls: "pthwk-panel-title", text: `Position image ${i + 1}` });
    const ico = (icon: string, label: string, fn: () => void) => {
      const x = head.createEl("button", { cls: "pthwk-tb-btn" });
      x.type = "button"; x.title = label; x.setAttribute("aria-label", label);
      setIcon(x, icon);
      x.addEventListener("click", fn);
    };
    ico("undo-2", "Undo", () => this.history("undo"));
    ico("redo-2", "Redo", () => this.history("redo"));
    ico("x", "Close", () => this.close());

    const main = doc.createElement("div");
    main.className = "pthwk-panel-main";
    main.createDiv({ cls: "pthwk-panel-hint", text: "Drag the picture, or use the arrow keys, to choose which part stays visible when it is cropped. The same part stays in view if you change the layout." });
    const frame = main.createDiv({ cls: "pthwk-focus-frame" });
    frame.style.aspectRatio = String(ca);
    frame.style.setProperty("--pthwk-frame-aspect", String(ca));
    frame.tabIndex = 0;
    const img = frame.createEl("img");
    img.draggable = false;
    img.alt = "";
    if (file) img.src = this.app.vault.getResourcePath(file);
    frame.createDiv({ cls: "pthwk-focus-grid" });
    const readout = main.createDiv({ cls: "pthwk-panel-hint pthwk-focus-readout" });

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
    footer.className = "pthwk-panel-footer";
    const actions = footer.createDiv({ cls: "pthwk-panel-actions" });
    const resetBtn = actions.createEl("button", { text: "Reset to centre" });
    resetBtn.disabled = !current;
    resetBtn.addEventListener("click", reset);
    footer.createDiv({ cls: "pthwk-spacer" });
    const done = footer.createEl("button", { text: "Done", cls: "mod-cta" });
    done.addEventListener("click", () => { this.leavePosition(); });

    this.body.replaceChildren(head, main, footer);
    frame.focus({ preventScroll: true });
  }

  private slot(b: Block, i: number, cellAspect = 1): HTMLElement {
    const doc = this.el.ownerDocument;
    const s = doc.createElement("div");
    s.className = "pthwk-slot" + (this.selected === i ? " is-selected" : "");
    s.dataset.slot = String(i);
    s.tabIndex = 0;
    s.setAttribute("role", "button");
    s.setAttribute("aria-label", `Image ${i + 1}`);
    s.setAttribute("aria-pressed", String(this.selected === i));
    s.addEventListener("keydown", (e) => {
      if (e.target !== s || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault(); e.stopPropagation();
      this.tap(i);
    });
    const span = b.spans[i];
    const file = this.fileFor(span);
    const img = doc.createElement("img");
    img.draggable = false;
    img.alt = "";
    if (file) img.src = this.app.vault.getResourcePath(file);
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
    s.createSpan({ cls: "pthwk-slot-num", text: String(i + 1) });
    const rm = s.createEl("button", { cls: "pthwk-slot-x" });
    rm.type = "button";
    rm.setAttribute("aria-label", `Remove image ${i + 1}`);
    rm.title = "Remove from this note";
    setIcon(rm, "x");
    rm.addEventListener("click", (e) => { e.stopPropagation(); this.remove(i); this.render(); });
    return s;
  }

  private collageSchematic(b: Block): HTMLElement {
    const doc = this.el.ownerDocument;
    const aspects = b.spans.map((s) => this.aspects.get(s.embed.target) ?? 1.5);
    const r = resolveTemplate(b.templateId, aspects, this.templates, b.overrides.aspect);
    const wrap = doc.createElement("div");
    wrap.className = "pthwk-schematic";
    const t = r.template;
    if (!t) {
      wrap.classList.add("is-strip");
      b.spans.forEach((_, i) => wrap.append(this.slot(b, i)));
      return wrap;
    }
    const grid = wrap.createDiv({ cls: "pthwk-schematic-grid" });
    // Same shape the page uses: Auto's chosen shape, or the template's own.
    const shape = collageAspect(r, b.overrides.height ?? this.getSettings().collageHeight) ?? undefined;
    grid.style.aspectRatio = shape ? String(shape) : t.aspect;
    grid.style.gridTemplateColumns = t.columns;
    grid.style.gridTemplateRows = t.rows;
    grid.style.gridTemplateAreas = t.areas.map((a) => `'${a}'`).join(" ");
    const cellAspect = cellAspects(t, shape);
    for (let i = 0; i < t.count && i < b.spans.length; i++) {
      const s = this.slot(b, i, cellAspect[i]);
      s.style.gridArea = LETTERS[i];
      grid.append(s);
    }
    if (r.overflow.length) {
      const extra = wrap.createDiv({ cls: "pthwk-schematic-extra" });
      extra.createDiv({ cls: "pthwk-panel-hint", text: `A collage holds up to ${t.count} images. These ones are shown as a gallery after it; select one and split before it to make a collage of the rest.` });
      const row = extra.createDiv({ cls: "pthwk-schematic is-strip" });
      r.overflow.forEach((i) => row.append(this.slot(b, i)));
      // Slots in the extra row must also take part in dragging.
      wrap.append(extra);
    }
    return wrap;
  }

  private gallerySchematic(b: Block): HTMLElement {
    const wrap = this.el.ownerDocument.createElement("div");
    wrap.className = "pthwk-schematic pthwk-gallery-preview";
    // The same justified rows as the page: lay them out at the note's real width, then scale the whole
    // thing down to fit this column, so tile shapes and crops match what the gallery will look like.
    const doc = this.el.ownerDocument;
    const pageWidth = Math.floor(this.view.contentDOM.clientWidth) || GALLERY_PREVIEW_WIDTH;
    const inner = doc.createElement("div");
    inner.className = "pthwk-gallery-inner";
    inner.style.width = `${pageWidth}px`;
    const slots = b.spans.map((_, i) => this.slot(b, i));
    this.galleryMounted?.dispose();
    this.galleryMounted = mountRows(inner, {
      settings: this.getSettings(),
      cells: slots,
      getAspect: (i) => this.aspects.get(b.spans[i].embed.target) ?? NaN,
      getFocus: (i) => b.spans[i].embed.params.focus,
      initialWidth: pageWidth,
    });
    wrap.append(inner);
    const fit = () => {
      const w = wrap.clientWidth;
      if (w > 0) inner.style.setProperty("--pthwk-fit", String(Math.min(1, w / pageWidth)));
    };
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    this.cleanups.push(() => ro.disconnect());
    return wrap;
  }

  private galleryMounted?: Mounted;
}

/** Fallback width for estimating gallery tile shapes when the editor has no measurable width. */
const GALLERY_PREVIEW_WIDTH = 700;

/** Owns the single open panel. */
export class EditPanelController {
  private panel: EditPanel | null = null;
  constructor(private app: App, private getTemplates: () => Template[], private getSettings: () => PatchworkSettings) {}

  open(view: EditorView, pos: number): void {
    if (this.panel?.isFor(view)) { this.panel.retarget(pos); return; }
    this.panel?.close();
    this.panel = null;
    const panel = new EditPanel(this.app, view, pos, this.getTemplates(), this.getSettings, () => { this.panel = null; });
    // It can close itself while opening (no block to edit); a dead panel must not be kept.
    if (!panel.isClosed()) this.panel = panel;
  }

  onUpdate(u: ViewUpdate): void { this.panel?.onUpdate(u); }
  closeIfLeft(): void { this.panel?.closeIfLeft(); }
  close(): void { this.panel?.close(); }
}
