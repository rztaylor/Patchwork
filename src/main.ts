import { MarkdownRenderChild, MarkdownView, Notice, Plugin, TFile } from "obsidian";
import { EditorView, ViewPlugin } from "@codemirror/view";
import { EditPanelController } from "./ui/editPanel";
import { refFromCollage, requestEdit, setEditHandler } from "./ui/editBridge";
import defaultTemplates from "./templates/default.json";
import { parseTemplateList, type Template } from "./core/templates";
import { attachCollage, refreshAllCollages } from "./collage/render";
import { closeLightbox, configureLightbox, handleImageClick } from "./lightbox/lightbox";
import { DEFAULT_SETTINGS, sanitizeSettings, type PatchworkSettings } from "./core/settings";
import { PatchworkSettingTab } from "./ui/settingsTab";
import { openSettingsPopover } from "./ui/settingsPopover";
import { setSettingsHandler } from "./ui/editBridge";
import { setDebugSink } from "./debug";
import { InsertCollageModal } from "./ui/insertCollage";
import { describeCalloutDom, galleryField, refreshGalleries } from "./livePreview/gallery";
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
    document.body.style.setProperty("--pthwk-collage-gap", `${s.collageGap}px`);
    document.body.style.setProperty("--pthwk-collage-radius", `${s.collageRadius}px`);
    for (const view of this.editors) {
      if (!view.dom.isConnected) { this.editors.delete(view); continue; }
      view.dispatch({ effects: refreshGalleries.of(null) });
    }
    this.app.workspace.getLeavesOfType("markdown").forEach((leaf) => (leaf.view as MarkdownView).previewMode?.rerender(true));
    refreshAllCollages();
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
      constructor(view: EditorView) { registry.add(view); }
      destroy() { /* removed lazily in applySettings when disconnected */ }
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
      openSettingsPopover(this, { anchor: req.anchor, kind: req.kind, file });
    });
    this.register(() => setSettingsHandler(null));

    // Dev aid: records which build Obsidian actually loaded, and when.
    this.app.vault.adapter.write("debug-loaded.txt", `loaded ${new Date().toISOString()}\nbuild  ${__BUILD__}\n`).catch(() => {});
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
        const stop = attachCollage(callout, this.templates, () => this.settings.fitExplicitTemplates);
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
    setDebugSink((msg) => { this.app.vault.adapter.append("debug-log.txt", `${new Date().toISOString()} ${msg}\n`).catch(() => {}); });
    this.register(() => setDebugSink(null));
    // Lightbox: capture phase, so it runs before Obsidian's own in-place image zoom.
    this.registerDomEvent(document, "click", handleImageClick, true);
    this.register(closeLightbox);
    this.registerEditorExtension(galleryField(this.app, () => this.settings));

    // Visual editor: the toolbar asks the bridge for the panel; the update listener keeps an open panel
    // pinned to its block as the note changes.
    const panel = new EditPanelController(this.app, () => this.templates, () => this.settings);
    setEditHandler((ref) => panel.open(ref.view, ref.pos));
    this.registerEditorExtension(EditorView.updateListener.of((u) => panel.onUpdate(u)));
    this.register(() => { setEditHandler(null); panel.close(); });
    // Debug: write the first collage callout's DOM to the vault so it can be inspected.
    this.addCommand({
      id: "insert-collage",
      name: "Insert collage",
      editorCallback: (editor, view) => {
        if (view instanceof MarkdownView) new InsertCollageModal(this.app, this.templates, editor, view).open();
      },
    });
    // Debug: paste a generated PNG into the open Insert collage modal, to exercise the paste path
    // when a real clipboard is not available (automated checks).
    this.addCommand({
      id: "debug-simulate-paste",
      name: "Debug: open Insert collage and simulate pasting an image",
      editorCallback: async (editor, view) => {
        if (!(view instanceof MarkdownView)) return;
        new InsertCollageModal(this.app, this.templates, editor, view).open();
        await new Promise((r) => setTimeout(r, 400));
        const canvas = document.createElement("canvas");
        canvas.width = 320; canvas.height = 200;
        const g = canvas.getContext("2d")!;
        g.fillStyle = "#c0392b"; g.fillRect(0, 0, 320, 200);
        g.fillStyle = "#fff"; g.font = "28px sans-serif"; g.fillText("pasted test", 80, 110);
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
        if (!blob) return;
        const dt = new DataTransfer();
        dt.items.add(new File([blob], "image.png", { type: "image/png" }));
        document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      },
    });
    // Debug: open the editor on the first collage, then paste a generated PNG into it.
    this.addCommand({
      id: "debug-editor-simulate-paste",
      name: "Debug: open editor on first collage and simulate pasting an image",
      callback: async () => {
        const callout = document.querySelector<HTMLElement>(".cm-editor .pthwk-collage-callout");
        const ref = callout ? refFromCollage(callout) : null;
        if (!ref) { new Notice("No collage found in an editor"); return; }
        setTimeout(async () => {
          const canvas = document.createElement("canvas");
          canvas.width = 320; canvas.height = 200;
          const g = canvas.getContext("2d")!;
          g.fillStyle = "#8e44ad"; g.fillRect(0, 0, 320, 200);
          g.fillStyle = "#fff"; g.font = "28px sans-serif"; g.fillText("editor paste", 70, 110);
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
          if (!blob) return;
          const dt = new DataTransfer();
          dt.items.add(new File([blob], "image.png", { type: "image/png" }));
          document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
        }, 700);
        requestEdit(ref);
      },
    });
    // Debug: fire a genuine click event on the Nth gallery/collage image, so the lightbox path can
    // be exercised when a real mouse click is not available (automated checks).
    this.addCommand({
      id: "debug-click-first-image",
      name: "Debug: click first gallery or collage image",
      callback: () => {
        const imgs = Array.from(document.querySelectorAll<HTMLImageElement>(".pthwk-gallery img, .pthwk-collage-callout img"));
        const target = imgs.find((i) => i.getBoundingClientRect().height > 0);
        target?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, view: window }));
      },
    });
    this.addCommand({
      id: "debug-dump-callout-html",
      name: "Debug: dump collage callout HTML",
      callback: async () => {
        const els = Array.from(document.querySelectorAll('.callout[data-callout^="collage"]'));
        const inEditor = !!els[0]?.closest(".cm-editor");
        const html = els.map((el) => el.outerHTML.replace(/src="[^"]+"/g, 'src="..."').replace(/<svg[\s\S]*?<\/svg>/g, "<svg/>")).join("\n\n") || "none found";
        const wrap = els[0]?.parentElement ? `${els[0].parentElement.tagName}.${els[0].parentElement.className}` : "";
        await this.app.vault.adapter.write(`debug-callout-${inEditor ? "livepreview" : "reading"}.html`, `<!-- parent: ${wrap} -->\n${html}`);
        new Notice(`Wrote debug-callout-${inEditor ? "livepreview" : "reading"}.html`);
      },
    });
    this.addCommand({
      id: "debug-describe-callout-dom",
      name: "Debug: describe collage callout DOM",
      callback: () => {
        const report = describeCalloutDom();
        console.log("[Patchwork]\n" + report);
        new Notice(report, 15000);
      },
    });
  }
}
