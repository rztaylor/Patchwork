// "Insert collage": choose how many images, pick a layout from thumbnails, pick images from the
// vault (several at once), and write the callout block at the cursor. Plain Obsidian Modal with
// buttons only, so it works with taps on mobile.
import { App, Editor, MarkdownView, Modal, Notice, TFile, prepareFuzzySearch } from "obsidian";
import { buildCollageBlock, ensureEmbed, padBlock } from "../core/collage";
import { isImageTarget, parseImageLine } from "../core/params";
import type { Template } from "../core/templates";
import { renderTemplateGrid } from "./templatePicker";

const MAX_SHOWN = 60;

export class InsertCollageModal extends Modal {
  private count = 3;
  private templateId: string | null = null;
  private selected: TFile[] = [];
  private query = "";

  private pickerEl!: HTMLElement;
  private countRow!: HTMLElement;
  private listEl!: HTMLElement;
  private statusEl!: HTMLElement;
  private insertBtn!: HTMLButtonElement;
  private allImages: TFile[];

  constructor(app: App, private templates: Template[], private editor: Editor, private view: MarkdownView) {
    super(app);
    this.allImages = app.vault.getFiles()
      .filter((f) => isImageTarget(f.path))
      .sort((a, b) => b.stat.mtime - a.stat.mtime);
    this.prefillFromSelection();
  }

  /** If the editor selection holds image embeds, start with those images chosen. */
  private prefillFromSelection(): void {
    const text = this.editor.getSelection();
    if (!text.trim()) return;
    const files: TFile[] = [];
    for (const raw of text.split("\n")) {
      const line = raw.replace(/^\s*>\s?/, ""); // allow a selected collage block
      const embeds = parseImageLine(line, true);
      embeds?.forEach((e) => {
        let name = e.target;
        try { name = decodeURI(name); } catch { /* keep as written */ }
        const f = this.app.metadataCache.getFirstLinkpathDest(name, this.view.file?.path ?? "");
        if (f instanceof TFile) files.push(f);
      });
    }
    if (files.length) {
      this.selected = files.slice(0, 9);
      this.count = Math.min(9, Math.max(2, files.length));
    }
  }

  onOpen(): void {
    const { contentEl } = this;
    this.modalEl.classList.add("pthwk-modal");
    this.titleEl.setText("Insert collage");

    contentEl.createEl("h4", { text: "Layout" });
    this.countRow = contentEl.createDiv({ cls: "pthwk-counts" });
    this.pickerEl = contentEl.createDiv();

    contentEl.createEl("h4", { text: "Images" });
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

    this.renderCounts();
    this.renderPicker();
    this.renderList();
    this.renderStatus();
  }

  onClose(): void { this.contentEl.empty(); }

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
    const rest = files.filter((f) => !this.selected.includes(f));
    const shown = [...this.selected, ...rest].slice(0, MAX_SHOWN + this.selected.length);
    if (shown.length === 0) {
      this.listEl.createDiv({ cls: "pthwk-empty", text: "No images found." });
      return;
    }
    for (const f of shown) {
      const order = this.selected.indexOf(f);
      const b = this.listEl.createEl("button", { cls: "pthwk-imgtile" + (order >= 0 ? " is-selected" : "") });
      b.setAttribute("aria-pressed", String(order >= 0));
      b.setAttribute("aria-label", f.name);
      const img = b.createEl("img");
      img.loading = "lazy";
      img.decoding = "async";
      img.src = this.app.vault.getResourcePath(f);
      img.alt = "";
      if (order >= 0) b.createSpan({ cls: "pthwk-badge-num", text: String(order + 1) });
      b.createSpan({ cls: "pthwk-imgname", text: f.name });
      b.addEventListener("click", () => this.toggle(f));
    }
    if (files.length > shown.length) this.listEl.createDiv({ cls: "pthwk-empty", text: `Showing ${shown.length} of ${files.length}. Type to narrow the list.` });
  }

  private toggle(f: TFile): void {
    const i = this.selected.indexOf(f);
    if (i >= 0) this.selected.splice(i, 1);
    else if (this.selected.length >= 9) { new Notice("A collage holds up to 9 images."); return; }
    else this.selected.push(f);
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
    let msg = `${n} image${n === 1 ? "" : "s"} selected`;
    if (chosen && chosen.count !== n) msg += ` (layout ${chosen.id} needs ${chosen.count}: the best fit will be used)`;
    else if (this.templateId === null) msg += " (layout picked automatically)";
    this.statusEl.setText(msg);
    this.insertBtn.disabled = n < 2;
  }

  private insert(): void {
    if (this.selected.length < 2) return;
    const sourcePath = this.view.file?.path ?? "";
    const embeds = this.selected.map((f) => ensureEmbed(this.app.fileManager.generateMarkdownLink(f, sourcePath)));
    const block = buildCollageBlock(this.effectiveTemplateId(), embeds);
    if (this.editor.getSelection()) {
      this.editor.replaceSelection(block);
    } else {
      const cursor = this.editor.getCursor();
      const line = this.editor.getLine(cursor.line);
      const prev = cursor.line > 0 ? this.editor.getLine(cursor.line - 1) : undefined;
      const next = cursor.line < this.editor.lastLine() ? this.editor.getLine(cursor.line + 1) : undefined;
      this.editor.replaceRange(padBlock(block, line.slice(0, cursor.ch), line.slice(cursor.ch), prev, next), cursor);
    }
    this.close();
  }
}
