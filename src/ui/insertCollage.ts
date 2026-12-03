// "Insert collage": choose how many images, pick a layout from thumbnails, pick images from the
// vault (several at once), and write the callout block at the cursor. Plain Obsidian Modal with
// buttons only, so it works with taps on mobile.
import { App, Editor, MarkdownView, Modal, Notice, TFile, prepareFuzzySearch } from "obsidian";
import { buildCollageBlock, ensureEmbed, padBlock } from "../core/collage";
import { isImageFile, nameForNewImage } from "../core/files";
import { isImageTarget } from "../core/params";
import { placeCollage, selectedEmbeds, widenToCollages } from "../core/selection";
import type { Template } from "../core/templates";
import { discardImages, saveNewImage } from "./attachments";
import { renderTemplateGrid } from "./templatePicker";

const MAX_SHOWN = 60;

/** A chosen image: one already in the vault, or a new one (from disk, paste or drop) saved on Insert. */
type Pick =
  | { kind: "vault"; file: TFile; source?: { index: number; text: string } }
  | { kind: "new"; file: File; name: string; url: string };

export class InsertCollageModal extends Modal {
  private count = 3;
  private templateId: string | null = null;
  private selected: Pick[] = [];
  /** Where each prefilled image was written, so picking it again keeps its text. */
  private sources = new Map<TFile, { index: number; text: string }>();
  private saving = false;
  private query = "";

  private pickerEl!: HTMLElement;
  private countRow!: HTMLElement;
  private listEl!: HTMLElement;
  private statusEl!: HTMLElement;
  private insertBtn!: HTMLButtonElement;
  private allImages: TFile[];
  private fileInput!: HTMLInputElement;
  private onPaste = (e: ClipboardEvent) => this.handlePaste(e);

  constructor(app: App, private templates: Template[], private editor: Editor, private view: MarkdownView) {
    super(app);
    this.allImages = app.vault.getFiles()
      .filter((f) => isImageTarget(f.path))
      .sort((a, b) => b.stat.mtime - a.stat.mtime);
    this.prefillFromSelection();
  }

  /** If the editor selection holds image embeds, start with those images chosen. */
  private prefillFromSelection(): void {
    if (!this.editor.getSelection().trim()) return;
    const { from, to } = this.selectionRange();
    const text = this.editor.getRange(from, to);
    const picks: Pick[] = [];
    selectedEmbeds(text).forEach((embed, index) => {
      let name = embed.target;
      try { name = decodeURI(name); } catch { /* keep as written */ }
      const file = this.app.metadataCache.getFirstLinkpathDest(name, this.view.file?.path ?? "");
      if (file instanceof TFile) {
        const source = { index, text: embed.text };
        if (!this.sources.has(file)) this.sources.set(file, source);
        picks.push({ kind: "vault", file, source });
      }
    });
    if (picks.length) {
      this.selected = picks.slice(0, 9);
      this.count = Math.min(9, Math.max(2, picks.length));
    }
  }

  /** The selected range, widened to whole collages where it touches one. */
  private selectionRange() {
    const from = this.editor.getCursor("from");
    const to = this.editor.getCursor("to");
    if (!this.editor.getSelection()) return { from, to };
    const wide = widenToCollages(this.editor.getValue().split("\n"), from.line, to.line);
    return {
      from: wide.from < from.line || /^\s*>/.test(this.editor.getLine(from.line)) ? { line: wide.from, ch: 0 } : from,
      to: wide.to > to.line || /^\s*>/.test(this.editor.getLine(to.line)) ? { line: wide.to, ch: this.editor.getLine(wide.to).length } : to,
    };
  }

  onOpen(): void {
    const { contentEl } = this;
    this.modalEl.classList.add("pthwk-modal");
    this.titleEl.setText("Insert collage");

    contentEl.createEl("h4", { text: "Layout" });
    this.countRow = contentEl.createDiv({ cls: "pthwk-counts" });
    this.pickerEl = contentEl.createDiv();

    contentEl.createEl("h4", { text: "Images" });
    const deviceRow = contentEl.createDiv({ cls: "pthwk-device" });
    const addBtn = deviceRow.createEl("button", { text: "Add from your device…" });
    this.fileInput = deviceRow.createEl("input", { type: "file" });
    this.fileInput.multiple = true;
    this.fileInput.accept = "image/*";
    this.fileInput.addClass("pthwk-hidden");
    addBtn.addEventListener("click", () => this.fileInput.click());
    this.fileInput.addEventListener("change", () => {
      this.addFiles(Array.from(this.fileInput.files ?? []));
      this.fileInput.value = "";
    });
    deviceRow.createSpan({ cls: "pthwk-hint", text: "or paste an image, or drop files here. They are copied into your attachment folder when you insert." });
    const search = contentEl.createEl("input", { type: "search", placeholder: "Search images in your vault" });
    search.addClass("pthwk-search");
    search.addEventListener("input", () => { this.query = search.value; this.renderList(); });
    this.listEl = contentEl.createDiv({ cls: "pthwk-imglist" });

    const footer = contentEl.createDiv({ cls: "pthwk-footer" });
    this.statusEl = footer.createSpan({ cls: "pthwk-status" });
    const cancel = footer.createEl("button", { text: "Cancel" });
    cancel.addEventListener("click", () => this.close());
    this.insertBtn = footer.createEl("button", { text: "Insert", cls: "mod-cta" });
    this.insertBtn.addEventListener("click", () => this.insert());

    // Paste works anywhere in the window while the modal is open; drop works on the modal.
    contentEl.ownerDocument.addEventListener("paste", this.onPaste, true);
    this.modalEl.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); });
    this.modalEl.addEventListener("drop", (e) => {
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length) { e.preventDefault(); this.addFiles(files); }
    });

    this.renderCounts();
    this.renderPicker();
    this.renderList();
    this.renderStatus();
  }

  onClose(): void {
    this.contentEl.ownerDocument.removeEventListener("paste", this.onPaste, true);
    this.selected.forEach((p) => { if (p.kind === "new") URL.revokeObjectURL(p.url); });
    this.contentEl.empty();
  }

  private handlePaste(e: ClipboardEvent): void {
    const files = Array.from(e.clipboardData?.files ?? []).filter(isImageFile);
    if (!files.length) return; // plain text paste (e.g. into the search box) is left alone
    e.preventDefault();
    e.stopPropagation();
    this.addFiles(files);
  }

  /** Queue images from disk, paste or drop. Nothing is written to the vault until Insert. */
  private addFiles(files: File[]): void {
    const images = files.filter(isImageFile);
    if (!images.length) { if (files.length) new Notice("Only image files can be added."); return; }
    const now = new Date();
    for (const f of images) {
      this.selected.push({ kind: "new", file: f, name: nameForNewImage(f, now), url: URL.createObjectURL(f) });
    }
    this.renderList();
    this.renderStatus();
  }

  private renderCounts(): void {
    this.countRow.replaceChildren();
    for (let n = 2; n <= 9; n++) {
      const b = this.countRow.createEl("button", { text: String(n), cls: "pthwk-count" });
      b.setAttribute("aria-pressed", String(n === this.count));
      b.setAttribute("aria-label", `${n} images`);
      if (n === this.count) b.addClass("is-selected");
      b.addEventListener("click", () => {
        this.count = n;
        // A layout for a different count no longer applies.
        const t = this.templates.find((x) => x.id === this.templateId);
        if (t && t.count !== n) this.templateId = null;
        this.renderCounts();
        this.renderPicker();
        this.renderStatus();
      });
    }
  }

  private renderPicker(): void {
    renderTemplateGrid(this.pickerEl, this.templates.filter((t) => t.count === this.count), {
      selectedId: this.templateId,
      showAuto: true,
      onPick: (id) => { this.templateId = id; this.renderPicker(); this.renderStatus(); },
    });
  }

  private renderList(): void {
    this.listEl.replaceChildren();
    let files = this.allImages;
    if (this.query.trim()) {
      const match = prepareFuzzySearch(this.query.trim());
      files = files
        .map((f) => ({ f, r: match(f.path) }))
        .filter((x) => x.r)
        .sort((a, b) => b.r!.score - a.r!.score)
        .map((x) => x.f);
    }
    // Chosen images stay visible at the top, in their chosen order.
    const chosenVault = new Set(this.selected.filter((p): p is Extract<Pick, { kind: "vault" }> => p.kind === "vault").map((p) => p.file));
    const rest = files.filter((f) => !chosenVault.has(f)).slice(0, MAX_SHOWN);
    if (this.selected.length + rest.length === 0) {
      this.listEl.createDiv({ cls: "pthwk-empty", text: "No images found." });
      return;
    }
    this.selected.forEach((p, order) => this.renderTile(p, order));
    rest.forEach((f) => this.renderTile({ kind: "vault", file: f }, -1));
    if (files.length - chosenVault.size > rest.length) {
      this.listEl.createDiv({ cls: "pthwk-empty", text: `Showing ${rest.length} of ${files.length - chosenVault.size}. Type to narrow the list.` });
    }
  }

  private renderTile(p: Pick, order: number): void {
    const name = p.kind === "vault" ? p.file.name : p.name;
    const b = this.listEl.createEl("button", { cls: "pthwk-imgtile" + (order >= 0 ? " is-selected" : "") + (p.kind === "new" ? " is-new" : "") });
    b.setAttribute("aria-pressed", String(order >= 0));
    b.setAttribute("aria-label", p.kind === "new" ? `${name} (new, from your device)` : name);
    const img = b.createEl("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.src = p.kind === "vault" ? this.app.vault.getResourcePath(p.file) : p.url;
    img.alt = "";
    if (order >= 0) b.createSpan({ cls: "pthwk-badge-num", text: String(order + 1) });
    if (p.kind === "new") b.createSpan({ cls: "pthwk-newtag", text: "new" });
    b.createSpan({ cls: "pthwk-imgname", text: name });
    b.addEventListener("click", () => this.toggle(p));
  }

  private toggle(p: Pick): void {
    const i = this.selected.findIndex((x) => (p.kind === "vault" ? x.kind === "vault" && x.file === p.file : x === p));
    if (i >= 0) {
      const [removed] = this.selected.splice(i, 1);
      if (removed.kind === "new") URL.revokeObjectURL(removed.url);
    } else {
      const source = p.kind === "vault" ? this.sources.get(p.file) : undefined;
      this.selected.push(p.kind === "vault" && source ? { ...p, source } : p);
    }
    this.renderList();
    this.renderStatus();
  }

  /** The template id that will be written: the chosen one only if its count matches the images. */
  private effectiveTemplateId(): string | null {
    const t = this.templates.find((x) => x.id === this.templateId);
    return t && t.count === this.selected.length ? t.id : null;
  }

  private renderStatus(): void {
    const n = this.selected.length;
    const chosen = this.templates.find((x) => x.id === this.templateId);
    const fresh = this.selected.filter((p) => p.kind === "new").length;
    let msg = `${n} image${n === 1 ? "" : "s"} selected`;
    if (fresh) msg += `, ${fresh} to be copied into your vault`;
    if (chosen && chosen.count !== n) msg += ` (layout ${chosen.id} needs ${chosen.count}: the best fit will be used)`;
    else if (this.templateId === null) msg += " (layout picked automatically)";
    this.statusEl.setText(msg);
    this.insertBtn.disabled = n < 2;
  }

  private async insert(): Promise<void> {
    if (this.selected.length < 2 || this.saving) return;
    this.saving = true;
    this.insertBtn.disabled = true;
    this.insertBtn.setText("Saving…");
    const sourcePath = this.view.file?.path ?? "";
    const created: TFile[] = [];
    let files: TFile[];
    try {
      files = [];
      for (const p of this.selected) {
        if (p.kind === "vault") { files.push(p.file); continue; }
        const saved = await saveNewImage(this.app, p.name, p.file, sourcePath);
        created.push(saved);
        files.push(saved);
      }
    } catch (err) {
      // Do not leave half the images behind.
      await discardImages(this.app, created);
      new Notice(`Could not save an image: ${(err as Error).message}`);
      this.saving = false;
      this.insertBtn.setText("Insert");
      this.renderStatus();
      return;
    }
    // Images taken from the selection keep their text (caption, settings) as written.
    const sources = this.selected.map((p) => (p.kind === "vault" ? p.source : undefined));
    const embeds = files.map((f, i) => sources[i]?.text ?? ensureEmbed(this.app.fileManager.generateMarkdownLink(f, sourcePath)));
    const block = buildCollageBlock(this.effectiveTemplateId(), embeds);
    let { from, to } = this.selectionRange();
    const used = new Set(sources.flatMap((x) => (x ? [x.index] : [])));
    // With none of the selected images used, leave the selection alone and add the block below it.
    if (!used.size && this.editor.getSelection()) from = to = { line: to.line, ch: this.editor.getLine(to.line).length };
    const selection = this.editor.getRange(from, to);
    const before = this.editor.getLine(from.line).slice(0, from.ch);
    const after = this.editor.getLine(to.line).slice(to.ch);
    const prev = from.line > 0 ? this.editor.getLine(from.line - 1) : undefined;
    const next = to.line < this.editor.lastLine() ? this.editor.getLine(to.line + 1) : undefined;
    const text = selection ? placeCollage(selection, block, used) : block;
    this.editor.replaceRange(padBlock(text, before, after, prev, next), from, to);
    this.close();
  }
}
