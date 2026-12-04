import { MarkdownRenderChild, MarkdownView, Notice, Plugin, TFile } from "obsidian";
import { EditorView, ViewPlugin } from "@codemirror/view";
import { EditPanelController } from "./ui/editPanel";
import { setEditHandler } from "./ui/editBridge";
import defaultTemplates from "./templates/default.json";
import { parseTemplateList, type Template } from "./core/templates";
import { attachCollage, refreshAllCollages } from "./collage/render";
import { closeLightbox, configureLightbox, handleImageClick } from "./lightbox/lightbox";
import { DEFAULT_SETTINGS, sanitizeSettings, type PatchworkSettings } from "./core/settings";
import { captionVariables } from "./core/caption";
import { PatchworkSettingTab } from "./ui/settingsTab";
import { closeSettingsPopover, openSettingsPopover, updateSettingsPopover } from "./ui/settingsPopover";
import { setSettingsHandler } from "./ui/editBridge";
import { galleryField, refreshGalleries } from "./livePreview/gallery";
import { processGalleries } from "./gallery/reading";

export default class PatchworkPlugin extends Plugin {
  settings: PatchworkSettings = { ...DEFAULT_SETTINGS };

  templates: Template[] = [];

  /** Every open Live Preview editor, so a settings change can rebuild its galleries. */
  private editors = new Set<EditorView>();
  private saveTimer = 0;

  /** Change settings: validate, store, save shortly after, and update everything on screen. */
  updateSettings(patch: Partial<PatchworkSettings>): void {
    this.settings = sanitizeSettings({ ...this.settings, ...patch });
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => { void this.saveData(this.settings); }, 400);
    this.applySettings();
  }

  /** Push the current settings to the editors, Reading view, collages and lightbox. */
  applySettings(): void {
    const s = this.settings;
    for (const doc of this.documents()) this.applyVariables(doc);
    for (const view of this.editors) {
      if (!view.dom.isConnected) { this.editors.delete(view); continue; }
      view.dispatch({ effects: refreshGalleries.of(null) });
    }
    this.app.workspace.getLeavesOfType("markdown").forEach((leaf) => (leaf.view as MarkdownView).previewMode?.rerender(true));
    refreshAllCollages();
  }

  /** The main window's document and any popout windows'. */
  private documents(): Set<Document> {
    const docs = new Set<Document>([document]);
    this.app.workspace.iterateAllLeaves((leaf) => { docs.add(leaf.view.containerEl.ownerDocument); });
    return docs;
  }

  private applyVariables(doc: Document): void {
    doc.body.style.setProperty("--pthwk-collage-gap", `${this.settings.collageGap}px`);
    doc.body.style.setProperty("--pthwk-collage-radius", `${this.settings.collageRadius}px`);
    for (const [name, value] of Object.entries(captionVariables(this.settings))) doc.body.style.setProperty(name, value);
  }

  /** Turn Patchwork off or on for one note by writing `patchwork: false` to its frontmatter. */
  async setNoteEnabled(file: TFile, enabled: boolean): Promise<void> {
    await this.app.fileManager.processFrontMatter(file, (fm) => {
      if (enabled) delete fm.patchwork; else fm.patchwork = false;
    });
  }

  noteEnabled(file: TFile | null): boolean {
    if (!file) return true;
    return (this.app.metadataCache.getFileCache(file)?.frontmatter as Record<string, unknown> | undefined)?.patchwork !== false;
  }

  /** The note an editor belongs to. */
  fileForEditor(view: EditorView): TFile | null {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const v = leaf.view as MarkdownView;
      if (v.containerEl.contains(view.dom)) return v.file;
    }
    return null;
  }

  async onload() {
    this.settings = sanitizeSettings(await this.loadData());
    this.addSettingTab(new PatchworkSettingTab(this.app, this));
    this.app.workspace.onLayoutReady(() => this.applySettings());
    configureLightbox(() => this.settings.lightbox);
    this.register(() => configureLightbox(() => true));
    // Registry of editors, kept by a view plugin so it is filled even before the first update.
    const registry = this.editors;
    this.registerEditorExtension(ViewPlugin.fromClass(class {
      constructor(private view: EditorView) { registry.add(view); }
      destroy() { registry.delete(this.view); }
    }));
    this.addCommand({
      id: "toggle-note",
      name: "Turn Patchwork on or off in this note",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file) return false;
        if (!checking) void this.setNoteEnabled(file, !this.noteEnabled(file));
        return true;
      },
    });
    setSettingsHandler((req) => {
      const file = req.view ? this.fileForEditor(req.view) : null;
      openSettingsPopover(this, { ...req, file });
    });
    this.register(() => { setSettingsHandler(null); closeSettingsPopover(); });
    this.registerEditorExtension(EditorView.updateListener.of(updateSettingsPopover));
    this.registerEvent(this.app.workspace.on("file-open", () => closeSettingsPopover()));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => closeSettingsPopover()));

    const parsed = parseTemplateList(defaultTemplates);
    parsed.errors.forEach((e) => console.warn(`Patchwork: default ${e}`));
    this.templates = parsed.templates;

    // Collage callouts and Reading view galleries share Obsidian's renderer, which also builds
    // Live Preview's callout widgets, so these post-processors cover both views.
    const disabledFor = (frontmatter: unknown) =>
      (frontmatter as Record<string, unknown> | undefined | null)?.patchwork === false;
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (disabledFor(ctx.frontmatter)) return;
      el.querySelectorAll<HTMLElement>('.callout[data-callout^="collage"]').forEach((callout) => {
        const stop = attachCollage(callout, this.templates, () => this.settings);
        const child = new MarkdownRenderChild(callout);
        child.onunload = stop;
        ctx.addChild(child);
      });
    });
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (!this.settings.enabled || disabledFor(ctx.frontmatter)) return;
      // Strict line breaks is an Obsidian editor option with no public accessor.
      const strict = !!(this.app.vault as unknown as { getConfig?: (k: string) => unknown }).getConfig?.("strictLineBreaks");
      processGalleries(el, {
        settings: this.settings,
        strictLineBreaks: strict,
        addCleanup: (host, fn) => {
          const child = new MarkdownRenderChild(host);
          child.onunload = fn;
          ctx.addChild(child);
        },
      });
    });
    // Lightbox: capture phase, so it runs before Obsidian's own in-place image zoom.
    // Popout windows have their own document: wire up each one, now and as they open.
    const watched = new Set<Document>();
    const watch = (doc: Document) => {
      if (watched.has(doc)) return;
      watched.add(doc);
      this.registerDomEvent(doc, "click", handleImageClick, true);
      this.applyVariables(doc);
    };
    watch(document);
    this.app.workspace.onLayoutReady(() => this.documents().forEach(watch));
    this.registerEvent(this.app.workspace.on("window-open", (_w, win) => watch(win.document)));
    this.registerEvent(this.app.workspace.on("window-close", (_w, win) => { watched.delete(win.document); }));
    this.register(() => watched.forEach((doc) => {
      doc.body.style.removeProperty("--pthwk-collage-gap");
      doc.body.style.removeProperty("--pthwk-collage-radius");
    }));
    this.register(closeLightbox);
    this.registerEditorExtension(galleryField(this.app, () => this.settings));

    // Visual editor: the toolbar asks the bridge for the panel; the update listener keeps an open panel
    // pinned to its block as the note changes.
    const panel = new EditPanelController(this.app, () => this.templates, () => this.settings);
    setEditHandler((ref) => panel.open(ref.view, ref.pos));
    this.registerEditorExtension(EditorView.updateListener.of((u) => panel.onUpdate(u)));
    this.register(() => { setEditHandler(null); panel.close(); });
    this.registerEvent(this.app.workspace.on("file-open", () => panel.closeIfLeft()));
    this.registerEvent(this.app.workspace.on("layout-change", () => panel.closeIfLeft()));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => panel.closeIfLeft()));
    this.addCommand({
      id: "insert-collage",
      name: "Insert collage",
      editorCallback: (editor, view) => {
        if (view instanceof MarkdownView) panel.openDraft(editor, view, "collage");
      },
    });
    this.addCommand({
      id: "insert-gallery",
      name: "Insert gallery",
      editorCallback: (editor, view) => {
        if (view instanceof MarkdownView) panel.openDraft(editor, view, "gallery");
      },
    });
  }
}
