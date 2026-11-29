// The floating editor panel for one gallery or collage. It never owns state about the block: every
// action is an editor transaction on the note's text, and the panel redraws from the note afterwards.
import { App, MarkdownView, Notice, TFile, prepareFuzzySearch, setIcon } from "obsidian";
import { EditorState } from "@codemirror/state";
import { EditorView, ViewUpdate } from "@codemirror/view";
import { readBlockLines } from "../core/block";
import { ensureEmbed } from "../core/collage";
import { appendEmbed, collageToGallery, fitTemplateToCount, galleryToCollage, moveEmbed, removeEmbed, replaceEmbed, swapEmbeds, withTemplateId } from "../core/edit";
import { isImageFile, nameForNewImage } from "../core/files";
import { findEmbedSpans, isImageTarget, type EmbedSpan } from "../core/params";
import { resolveTemplate, type Template } from "../core/templates";
import type { GallerySettings } from "../gallery/layout";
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
}

const LETTERS = "abcdefghi";
const MIN_IMAGES = 2;
const MAX_IMAGES = 9;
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
  private trayQuery = "";
  private trayFilter: TrayFilter = "all";
  private trayList: TFile[] = [];
  private onPaste = (e: ClipboardEvent) => this.handlePaste(e);
  private aspects = new Map<string, number>();
  private raf = 0;

  constructor(
    private app: App,
    private view: EditorView,
    pos: number,
    private templates: Template[],
    private getSettings: () => GallerySettings,
    private onClosed: () => void,
  ) {
    this.pos = pos;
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

  close(): void {
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
    this.el.ownerDocument.removeEventListener("paste", this.onPaste, true);
    this.ro?.disconnect();
    this.overlay.remove();
    if (this.raf) cancelAnimationFrame(this.raf);
    this.onClosed();
  }

  /** Called for every editor update: keep our position pinned to the block as text above it changes. */
  onUpdate(u: ViewUpdate): void {
    if (u.view !== this.view || !u.docChanged) return;
    this.pos = u.changes.mapPos(this.pos, -1);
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
    return { kind: r.kind, from, to, text, templateId: r.templateId, spans: findEmbedSpans(text) };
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

  private swap(a: number, b: number): void { this.edit((t) => swapEmbeds(t, a, b)); }
  private move(a: number, b: number): void { this.edit((t) => moveEmbed(t, a, b)); }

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
    this.edit((text) => {
      let out = text;
      const queue = [...files];
      if (replaceIndex !== null && queue.length) out = replaceEmbed(out, replaceIndex, this.linkFor(queue.shift()!));
      for (const f of queue) {
        if (findEmbedSpans(out).length >= MAX_IMAGES) { new Notice(`Up to ${MAX_IMAGES} images are allowed.`); break; }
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
    this.applyFiles(created, replaceIndex);
  }

  /** Clicking a tray image replaces the selected slot, or adds to the end if none is selected. */
  private trayPick(file: TFile): void {
    const b = this.read();
    if (!b) return;
    if (this.selected === null && b.spans.length >= MAX_IMAGES) { new Notice(`Up to ${MAX_IMAGES} images are allowed.`); return; }
    this.applyFiles([file], this.selected);
  }

  private handlePaste(e: ClipboardEvent): void {
    const files = Array.from(e.clipboardData?.files ?? []).filter(isImageFile);
    if (!files.length) return; // plain text (e.g. into the search box) is left alone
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
      this.edit(() => gallery + post);
    } else {
      const pre = prev !== undefined && /^\s*>/.test(prev) ? "\n" : "";
      const post = next !== undefined && next.trim() ? "\n" : "";
      this.edit((t) => pre + galleryToCollage(t) + post);
      this.pos += pre.length; // the block now starts after the blank line we added
    }
    this.selected = null;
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
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.close(); return; }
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
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
    const doc = this.el.ownerDocument;
    const b = this.read();
    if (!b) { this.close(); return; }
    if (this.selected !== null && this.selected >= b.spans.length) this.selected = null;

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
      const file = this.fileFor(b.spans[i]);
      actions.createSpan({ cls: "pthwk-panel-sel", text: `Image ${i + 1}` });
      const open = actions.createEl("button", { text: "Open file" });
      open.disabled = !file;
      open.addEventListener("click", () => { if (file) this.app.workspace.getLeaf("tab").openFile(file); });
      const replaceInput = this.fileInput(false, (files) => void this.addNewFiles(files, i));
      const replace = actions.createEl("button", { text: "Replace from your device…" });
      replace.title = "Pick an image from your computer or phone. You can also paste an image to replace this one.";
      replace.addEventListener("click", () => replaceInput.click());
      actions.append(replaceInput);
      const rm = actions.createEl("button", { text: "Remove", cls: "mod-warning" });
      rm.disabled = b.spans.length <= MIN_IMAGES;
      rm.title = rm.disabled ? `Needs at least ${MIN_IMAGES} images` : "Remove from this note (the file stays in your vault)";
      rm.addEventListener("click", () => this.remove(i));
    } else {
      actions.createSpan({ cls: "pthwk-panel-hint", text: "Drag an image onto another to " + (b.kind === "collage" ? "swap them" : "move it") + ", or tap one image and then another. Tap an image first, then pick or paste a picture, to replace it." });
    }

    const main = doc.createElement("div");
    main.className = "pthwk-panel-main has-side";
    const left = main.createDiv({ cls: "pthwk-col" });
    left.append(schematic);
    const full = b.spans.length >= MAX_IMAGES;
    const addInput = this.fileInput(true, (files) => void this.addNewFiles(files, null));
    const add = left.createDiv({ cls: "pthwk-add-tile" + (full ? " is-disabled" : "") });
    if (!full) add.dataset.add = "1";
    add.setText(full ? `Maximum of ${MAX_IMAGES} images` : "+ Add image: drop one here, click an image on the right, or paste");
    if (!full) add.addEventListener("click", () => addInput.click());
    left.append(addInput);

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
    this.buildTray(side, b, addInput);
    const footer = doc.createElement("div");
    footer.className = "pthwk-panel-footer";
    footer.append(actions);
    const conv = footer.createEl("button", { text: b.kind === "collage" ? "Convert to gallery" : "Convert to collage" });
    conv.title = b.kind === "collage"
      ? "Turn this collage into an auto-gallery (the callout title, if any, is dropped)"
      : "Turn this gallery into a collage with an automatic layout";
    conv.addEventListener("click", () => this.convert(b));
    const done = footer.createEl("button", { text: "Done", cls: "mod-cta" });
    done.addEventListener("click", () => this.close());
    this.body.replaceChildren(head, main, footer);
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
        img.loading = "lazy"; img.decoding = "async"; img.alt = "";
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
      dropSelector: "[data-slot],[data-add]",
      onTap: (el) => { const f = this.trayList[Number(el.dataset.tile)]; if (f) this.trayPick(f); },
      onDrop: (el, target) => {
        const f = this.trayList[Number(el.dataset.tile)];
        if (!f) return;
        if (target.dataset.slot !== undefined) this.applyFiles([f], Number(target.dataset.slot));
        else if (target.dataset.add !== undefined) this.applyFiles([f], null);
      },
    }));
  }

  private slot(b: Block, i: number): HTMLElement {
    const doc = this.el.ownerDocument;
    const s = doc.createElement("div");
    s.className = "pthwk-slot" + (this.selected === i ? " is-selected" : "");
    s.dataset.slot = String(i);
    const span = b.spans[i];
    const file = this.fileFor(span);
    const img = doc.createElement("img");
    img.draggable = false;
    img.alt = "";
    if (file) img.src = this.app.vault.getResourcePath(file);
    const f = span.embed.params.focus;
    if (f) img.style.objectPosition = `${f.x}% ${f.y}%`;
    img.addEventListener("load", () => {
      if (img.naturalWidth && img.naturalHeight) this.aspects.set(span.embed.target, img.naturalWidth / img.naturalHeight);
    });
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
    const r = resolveTemplate(b.templateId, aspects, this.templates);
    const wrap = doc.createElement("div");
    wrap.className = "pthwk-schematic";
    const t = r.template;
    if (!t) {
      wrap.classList.add("is-strip");
      b.spans.forEach((_, i) => wrap.append(this.slot(b, i)));
      return wrap;
    }
    const grid = wrap.createDiv({ cls: "pthwk-schematic-grid" });
    grid.style.aspectRatio = t.aspect;
    grid.style.gridTemplateColumns = t.columns;
    grid.style.gridTemplateRows = t.rows;
    grid.style.gridTemplateAreas = t.areas.map((a) => `'${a}'`).join(" ");
    for (let i = 0; i < t.count && i < b.spans.length; i++) {
      const s = this.slot(b, i);
      s.style.gridArea = LETTERS[i];
      grid.append(s);
    }
    if (r.overflow.length) {
      const extra = wrap.createDiv({ cls: "pthwk-schematic-extra" });
      extra.createDiv({ cls: "pthwk-panel-hint", text: "Extra images (shown stacked below the collage)" });
      const row = extra.createDiv({ cls: "pthwk-schematic is-strip" });
      r.overflow.forEach((i) => row.append(this.slot(b, i)));
      // Slots in the extra row must also take part in dragging.
      wrap.append(extra);
    }
    return wrap;
  }

  private gallerySchematic(b: Block): HTMLElement {
    const wrap = this.el.ownerDocument.createElement("div");
    wrap.className = "pthwk-schematic is-strip";
    b.spans.forEach((_, i) => wrap.append(this.slot(b, i)));
    return wrap;
  }
}

/** Owns the single open panel. */
export class EditPanelController {
  private panel: EditPanel | null = null;
  constructor(private app: App, private getTemplates: () => Template[], private getSettings: () => GallerySettings) {}

  open(view: EditorView, pos: number): void {
    if (this.panel?.isFor(view)) { this.panel.retarget(pos); return; }
    this.panel?.close();
    this.panel = new EditPanel(this.app, view, pos, this.getTemplates(), this.getSettings, () => { this.panel = null; });
  }

  onUpdate(u: ViewUpdate): void { this.panel?.onUpdate(u); }
  close(): void { this.panel?.close(); }
}
