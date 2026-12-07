import { type Editor, MarkdownRenderChild, MarkdownView, Notice, Plugin, TFile } from "obsidian";
import { EditorView, ViewPlugin } from "@codemirror/view";
import { EditPanelController } from "./ui/editPanel";
import { setEditHandler } from "./ui/editBridge";
import defaultTemplates from "./templates/default.json";
import { parseTemplateList, type Template } from "./core/templates";
import { attachCollage, redrawCollagesIn, refreshAllCollages } from "./collage/render";
import { closeLightbox, configureLightbox, handleImageClick, handleImageKey, openLightbox, type LightboxEntry } from "./lightbox/lightbox";
import { readBlockLines } from "./core/block";
import { spanIndexAt } from "./core/keyboard";
import { findEmbedSpans } from "./core/params";
import { embedFile } from "./ui/panelSource";
import { DEFAULT_SETTINGS, sanitizeSettings, type PatchworkSettings } from "./core/settings";
import { captionVariables } from "./core/caption";
import { frameVariables } from "./core/frame";
import { noteGalleryOverrides, withNoteGallery } from "./core/noteSettings";
import { PatchworkSettingTab } from "./ui/settingsTab";
import { closeSettingsPopover, openSettingsPopover, updateSettingsPopover } from "./ui/settingsPopover";
import { setSettingsHandler } from "./ui/editBridge";
import { galleryField, refreshGalleries } from "./livePreview/gallery";
import { processGalleries } from "./gallery/reading";
import { processFloats } from "./float/reading";
import { floatPlugin } from "./livePreview/float";
import { alignEditAt, type Align } from "./core/float";
import { NOTE_OFF_CLASS, noteSwitchAttributes, noteSwitchWatcher } from "./livePreview/noteSwitch";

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

  /** The settings file changed outside the plugin (Obsidian Sync, or edited by hand): load and apply it. */
  async onExternalSettingsChange(): Promise<void> {
    this.settings = sanitizeSettings(await this.loadData());
    this.applySettings();
  }

  /** Push the current settings to the editors, Reading view, collages and lightbox. */
  applySettings(): void {
    for (const doc of this.documents()) this.applyVariables(doc);
    for (const view of this.editors) {
      if (!view.dom.isConnected) { this.editors.delete(view); continue; }
      view.dispatch({ effects: refreshGalleries.of(null) });
    }
    this.app.workspace.getLeavesOfType("markdown").forEach((leaf) => (leaf.view as MarkdownView).previewMode?.rerender(true));
    refreshAllCollages(this.documents(), this.templates, () => this.settings);
  }

  /** The main window's document and any popout windows'. */
  private documents(): Set<Document> {
    const docs = new Set<Document>([window.document]);
    this.app.workspace.iterateAllLeaves((leaf) => { docs.add(leaf.view.containerEl.ownerDocument); });
    return docs;
  }

  private applyVariables(doc: Document): void {
    doc.body.style.setProperty("--patchwork-collage-gap", `${this.settings.collageGap}px`);
    doc.body.style.setProperty("--patchwork-collage-radius", `${this.settings.collageRadius}px`);
    for (const [name, value] of Object.entries(captionVariables(this.settings))) doc.body.style.setProperty(name, value);
    for (const [name, value] of Object.entries(frameVariables(this.settings))) doc.body.style.setProperty(name, value);
    doc.body.style.setProperty("--patchwork-max-height", `${this.settings.maxHeight}px`);
    doc.body.toggleClass("patchwork-limit-height", this.settings.limitHeight);
  }

  /** Turn Patchwork off or on for one note by writing `patchwork: false` to its frontmatter. */
  async setNoteEnabled(file: TFile, enabled: boolean): Promise<void> {
    await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
      if (enabled) delete fm.patchwork; else fm.patchwork = false;
    });
  }

  noteEnabled(file: TFile | null): boolean {
    if (!file) return true;
    return this.app.metadataCache.getFileCache(file)?.frontmatter?.patchwork !== false;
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
    // When Patchwork joins an editor that is already open (the plugin was turned on or updated), the
    // collages on screen still carry the previous copy's toolbars, whose buttons call nothing. Live
    // Preview puts its widgets back after the extensions change, so redraw them on the next frame.
    const registry = this.editors;
    const templates = () => this.templates;
    const settings = () => this.settings;
    this.registerEditorExtension(ViewPlugin.fromClass(class {
      constructor(private view: EditorView) {
        registry.add(view);
        const win = view.dom.ownerDocument.defaultView ?? window;
        win.requestAnimationFrame(() => redrawCollagesIn(view.dom, templates(), settings));
      }
      destroy() { registry.delete(this.view); }
    }));
    this.addCommand({
      id: "toggle-note",
      name: "Turn on or off in this note",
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
    // A note with patchwork: false is marked, so features drawn by CSS alone (the height limit) skip it.
    this.registerMarkdownPostProcessor((el, ctx) => { el.toggleClass(NOTE_OFF_CLASS, disabledFor(ctx.frontmatter)); });
    this.registerEditorExtension(noteSwitchAttributes);
    // Live Preview keeps a collage's callout while its text is unchanged: when the note is turned off or
    // on, put its collages back as plain callouts or draw them again.
    this.registerEditorExtension(noteSwitchWatcher((view) => redrawCollagesIn(view.dom, this.templates, () => this.settings)));
    // Reading view re-renders only the sections whose text changed, so a collage's section keeps how it
    // was drawn. When a note is turned off or on, render its open Reading views again.
    const offNotes = new Set<string>();
    this.app.workspace.onLayoutReady(() => {
      for (const f of this.app.vault.getMarkdownFiles()) {
        if (disabledFor(this.app.metadataCache.getFileCache(f)?.frontmatter)) offNotes.add(f.path);
      }
    });
    this.registerEvent(this.app.vault.on("rename", (f, oldPath) => {
      if (offNotes.delete(oldPath)) offNotes.add(f.path);
    }));
    this.registerEvent(this.app.metadataCache.on("changed", (file, _data, cache) => {
      const off = disabledFor(cache.frontmatter);
      const before = offNotes.has(file.path);
      if (off) offNotes.add(file.path); else offNotes.delete(file.path);
      if (off === before) return;
      this.app.workspace.getLeavesOfType("markdown").forEach((leaf) => {
        const view = leaf.view as MarkdownView;
        if (view.file?.path === file.path) view.previewMode?.rerender(true);
      });
    }));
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
        // The note's own gallery settings (its properties) over the plugin's.
        settings: withNoteGallery(this.settings, noteGalleryOverrides(ctx.frontmatter)),
        strictLineBreaks: strict,
        addCleanup: (host, fn) => {
          const child = new MarkdownRenderChild(host);
          child.onunload = fn;
          ctx.addChild(child);
        },
      });
    });
    // Floated pictures (pw:float): opt-in per picture, so not tied to the auto-gallery switch.
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (disabledFor(ctx.frontmatter)) return;
      processFloats(el, {
        settings: this.settings,
        addCleanup: (host, fn) => {
          const child = new MarkdownRenderChild(host);
          child.onunload = fn;
          ctx.addChild(child);
        },
      });
    });
    this.registerEditorExtension(floatPlugin(() => this.settings));
    // Keyboard route to the alignment buttons: Live Preview pictures are not Tab stops, but the cursor
    // can reach a picture's line. Each command is offered only when it would change that picture.
    const floatCommand = (id: string, name: string, align: Align | null) => this.addCommand({
      id, name,
      editorCheckCallback: (checking, editor, view) => {
        if (!(view instanceof MarkdownView) || !this.noteEnabled(view.file)) return false;
        const s = this.settings;
        const cursor = editor.getCursor();
        const edit = alignEditAt(editor.getValue().split("\n"), cursor.line, cursor.ch, align, s.floatWidth, s.enabled ? { sameLine: s.sameLine } : null);
        if (!edit) return false;
        if (!checking) editor.replaceRange(edit.insert, { line: edit.line, ch: edit.from }, { line: edit.line, ch: edit.to });
        return true;
      },
    });
    floatCommand("float-left-at-cursor", "Float the picture at the cursor left", "left");
    floatCommand("float-right-at-cursor", "Float the picture at the cursor right", "right");
    floatCommand("center-at-cursor", "Centre the picture at the cursor", "center");
    floatCommand("float-none-at-cursor", "Stop floating or centring the picture at the cursor", null);
    // Lightbox: capture phase, so it runs before Obsidian's own in-place image zoom.
    // Popout windows have their own document: wire up each one, now and as they open.
    const watched = new Set<Document>();
    const watch = (doc: Document) => {
      if (watched.has(doc)) return;
      watched.add(doc);
      this.registerDomEvent(doc, "click", handleImageClick, true);
      this.registerDomEvent(doc, "keydown", handleImageKey);
      this.applyVariables(doc);
    };
    watch(window.document);
    this.app.workspace.onLayoutReady(() => this.documents().forEach(watch));
    this.registerEvent(this.app.workspace.on("window-open", (_w, win) => watch(win.document)));
    this.registerEvent(this.app.workspace.on("window-close", (_w, win) => { watched.delete(win.document); }));
    this.register(() => watched.forEach((doc) => {
      doc.body.style.removeProperty("--patchwork-collage-gap");
      doc.body.style.removeProperty("--patchwork-collage-radius");
      doc.body.style.removeProperty("--patchwork-max-height");
      for (const name of Object.keys(frameVariables(DEFAULT_SETTINGS))) doc.body.style.removeProperty(name);
      doc.body.removeClass("patchwork-limit-height");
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

    // Keyboard access: the toolbar and a click on a picture need a mouse, but a keyboard user's cursor
    // can reach the block's lines. These act on the gallery or collage there.
    const blockAtCursor = (editor: Editor, view: unknown) => {
      if (!(view instanceof MarkdownView) || !view.file || !this.noteEnabled(view.file)) return null;
      const lines = editor.getValue().split("\n");
      const r = readBlockLines(lines, editor.getCursor().line, this.settings.sameLine);
      if (!r || (r.kind === "gallery" && !this.settings.enabled)) return null;
      return { view, kind: r.kind, from: editor.posToOffset({ line: r.startLine, ch: 0 }), text: lines.slice(r.startLine, r.endLine + 1).join("\n") };
    };
    this.addCommand({
      id: "edit-at-cursor",
      name: "Edit the gallery or collage at the cursor",
      editorCheckCallback: (checking, editor, view) => {
        // Obsidian's editor wraps a CodeMirror view, which the editor dialog works on.
        const cm = (editor as unknown as { cm?: EditorView }).cm;
        const b = cm ? blockAtCursor(editor, view) : null;
        if (!b || !cm) return false;
        if (!checking) panel.open(cm, b.from);
        return true;
      },
    });
    this.addCommand({
      id: "settings-at-cursor",
      name: "Show the settings of the gallery or collage at the cursor",
      editorCheckCallback: (checking, editor, view) => {
        const cm = (editor as unknown as { cm?: EditorView }).cm;
        const b = cm ? blockAtCursor(editor, view) : null;
        if (!b || !cm) return false;
        if (checking) return true;
        // The editor shows a block's source while it has focus, and draws it once focus leaves (the
        // popover takes it). Let it draw first, so the popover sits under the block's toolbar Settings
        // button, as after a click, and previews changes on the block. If it is not drawn, use the cursor.
        cm.contentDOM.blur();
        const open = () => {
          const end = b.from + b.text.length;
          const drawn = Array.from(cm.contentDOM.querySelectorAll<HTMLElement>(".patchwork-collage, .patchwork-gallery")).find((g) => {
            try { const p = cm.posAtDOM(g); return p >= b.from && p <= end; } catch { return false; }
          });
          const gear = drawn?.querySelector<HTMLElement>(":scope > .patchwork-toolbar button[aria-label='Settings']") ?? undefined;
          const at = gear ? undefined : cm.coordsAtPos(cm.state.selection.main.head) ?? undefined;
          openSettingsPopover(this, {
            anchor: gear ?? cm.contentDOM, kind: b.kind, view: cm, pos: b.from, blockEl: gear ? drawn : undefined,
            file: b.view.file, at, keyboard: true, returnTo: cm.contentDOM,
          });
        };
        const win = cm.contentDOM.ownerDocument.defaultView ?? window;
        win.requestAnimationFrame(() => win.requestAnimationFrame(open));
        return true;
      },
    });
    this.addCommand({
      id: "view-at-cursor",
      name: "Show the gallery or collage at the cursor in the image viewer",
      editorCheckCallback: (checking, editor, view) => {
        const b = this.settings.lightbox ? blockAtCursor(editor, view) : null;
        if (!b) return false;
        if (checking) return true;
        const spans = findEmbedSpans(b.text);
        const at = spanIndexAt(spans, editor.posToOffset(editor.getCursor()) - b.from);
        const entries: LightboxEntry[] = [];
        let start = 0;
        spans.forEach((span, i) => {
          const file = embedFile(this.app, span, b.view.file!.path);
          if (!file) return;
          if (i <= at) start = entries.length;
          const caption = span.embed.params.caption;
          entries.push({ src: this.app.vault.getResourcePath(file), caption, name: caption ?? file.name });
        });
        if (!entries.length) { new Notice("None of these images were found in the vault."); return true; }
        openLightbox(b.view.containerEl.ownerDocument, entries, start);
        return true;
      },
    });
  }
}
