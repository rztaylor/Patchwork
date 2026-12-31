import { Plugin, type TFile } from "obsidian";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { EditPanelController } from "./ui/editPanel";
import { setCollageDropHandler, setEditHandler, setPictureEditHandler, setSettingsHandler } from "./ui/editBridge";
import { PictureDialogController } from "./ui/pictureDialog";
import { Dialogs } from "./ui/dialogs";
import defaultTemplates from "./templates/default.json";
import { parseTemplateList, type Template } from "./core/templates";
import { Collages } from "./collage/render";
import { closeLightbox, configureLightbox, handleImageClick, handleImageKey } from "./lightbox/lightbox";
import { cursorBesidePicture } from "./livePreview/lightboxCursor";
import { cleanupWith, noteIn, rerenderReadingViews, strictLineBreaks, updateCardEditors, whenStyled } from "./obsidian";
import { COLLAGE_CALLOUT } from "./gallery/embeds";
import { DEFAULT_SETTINGS, sanitizeSettings, type PatchworkSettings } from "./core/settings";
import type { TrayOrder } from "./core/files";
import { pageClasses, pageVariables } from "./core/pageStyle";
import { nextFrame } from "./dom";
import { noteGalleryOverrides, withNoteGallery } from "./core/noteSettings";
import { PatchworkSettingTab } from "./ui/settingsTab";
import { closeSettingsPopover, openSettingsPopover, updateSettingsPopover } from "./ui/settingsPopover";
import { registerCommands } from "./ui/commands";
import { registerIcons } from "./ui/icons";
import { registerPictureMenu } from "./ui/pictureMenu";
import { collageField } from "./livePreview/collage";
import { galleryField, refreshGalleries, rereadGalleries } from "./livePreview/gallery";
import { isImagePath } from "./core/files";
import { processGalleries } from "./gallery/reading";
import { processFloats } from "./float/reading";
import { floatPlugin } from "./livePreview/float";
import { floatWrapField, floatWrapKeys, floatWrapMeasure } from "./livePreview/floatWrap";
import { noteSwitchAttributes, noteSwitchWatcher } from "./livePreview/noteSwitch";
import { NOTE_OFF_CLASS } from "./core/noteSettings";
import { isOffNote, noteEnabled, setNoteEnabled, watchNoteSwitches } from "./noteOff";
import { cancelDrags } from "./ui/dragGesture";

export default class PatchworkPlugin extends Plugin {
  settings: PatchworkSettings = { ...DEFAULT_SETTINGS };

  templates: Template[] = [];

  private collages = new Collages(() => this.templates, () => this.settings);

  /** Every open Live Preview editor, so a settings change can rebuild its galleries. */
  private editors = new Set<EditorView>();
  private saveTimer = 0;

  /** Write a pending settings save now. */
  private async flushSave(): Promise<void> {
    if (!this.saveTimer) return;
    window.clearTimeout(this.saveTimer);
    this.saveTimer = 0;
    await this.saveData(this.settings);
  }

  /** Change settings: validate, store, save shortly after, and update everything on screen. */
  updateSettings(patch: Partial<PatchworkSettings>): void {
    this.settings = sanitizeSettings({ ...this.settings, ...patch });
    this.saveSoon();
    this.applySettings();
  }

  /** Remember the order of the editor's image list. Nothing in a note depends on it, so nothing is redrawn. */
  private setTrayOrder(trayOrder: TrayOrder): void {
    this.settings = { ...this.settings, trayOrder };
    this.saveSoon();
  }

  /** Save the settings shortly, once however many changes come in together. */
  private saveSoon(): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => { this.saveTimer = 0; void this.saveData(this.settings); }, 400);
  }

  /** The settings file changed outside the plugin (Obsidian Sync, or edited by hand): load and apply it. */
  async onExternalSettingsChange(): Promise<void> {
    this.settings = sanitizeSettings(await this.loadData());
    this.applySettings();
  }

  /** Push the current settings to the editors, Reading view, collages and lightbox. */
  applySettings(): void {
    const docs = this.documents();
    for (const view of this.editors) {
      if (!view.dom.isConnected) { this.editors.delete(view); continue; }
      // A canvas card being edited is in a frame of its own, which has the variables only as they were when it opened.
      docs.add(view.dom.ownerDocument);
    }
    for (const doc of docs) this.applyVariables(doc);
    for (const view of this.editors) view.dispatch({ effects: refreshGalleries.of(null) });
    rerenderReadingViews(this.app);
    for (const doc of docs) this.collages.redrawIn(doc);
  }

  /** The main window's document and any popout windows'. */
  private documents(): Set<Document> {
    const docs = new Set<Document>([window.document]);
    this.app.workspace.iterateAllLeaves((leaf) => { docs.add(leaf.view.containerEl.ownerDocument); });
    return docs;
  }

  /** Put the page-wide style variables and classes on a window's body. */
  private applyVariables(doc: Document): void {
    for (const [name, value] of Object.entries(pageVariables(this.settings))) doc.body.style.setProperty(name, value);
    for (const [name, on] of Object.entries(pageClasses(this.settings))) doc.body.toggleClass(name, on);
  }

  /** Take them off again when Patchwork unloads. */
  private removeVariables(doc: Document): void {
    for (const name of Object.keys(pageVariables(this.settings))) doc.body.style.removeProperty(name);
    for (const name of Object.keys(pageClasses(this.settings))) doc.body.removeClass(name);
  }

  /** Turn Patchwork off or on for one note by writing `patchwork: false` to its frontmatter. False if that failed. */
  setNoteEnabled(file: TFile, enabled: boolean): Promise<boolean> { return setNoteEnabled(this.app, file, enabled); }

  noteEnabled(file: TFile | null): boolean { return noteEnabled(this.app, file); }

  async onload() {
    this.settings = sanitizeSettings(await this.loadData());
    registerIcons();
    this.addSettingTab(new PatchworkSettingTab(this.app, this));
    configureLightbox(() => this.settings.lightbox, (block, y) => cursorBesidePicture(block, y, this.settings.sameLine));
    this.register(() => configureLightbox(() => true));
    // A change saved shortly after it is made is written now if the plugin unloads, or Obsidian quits, first.
    this.register(() => { void this.flushSave(); });
    this.registerEvent(this.app.workspace.on("quit", (tasks) => tasks.add(() => this.flushSave())));
    // A drag in progress ends with the plugin: its listeners, preview and drop line go with it.
    this.register(cancelDrags);
    // Registry of editors, kept by a view plugin so it is filled even before the first update.
    // It also has the editor's collages taken over. When Patchwork joins an editor that is already open (it
    // was turned on or updated), they still carry the previous copy's toolbars, whose buttons call nothing.
    // A callout that is out of the page at that moment (scrolled away, folded, or shown as text) cannot be
    // found, and Obsidian puts the same element back later without running the post-processor again. A
    // callout stands in for its lines, so its return always changes the visible text: look again then.
    // Plugins hear of a change before the page has it, so both looks wait for the next frame.
    const registry = this.editors;
    const collages = this.collages;
    this.register(() => collages.dispose());
    this.registerEditorExtension(ViewPlugin.fromClass(class {
      constructor(private view: EditorView) {
        registry.add(view);
        this.takeOver();
      }
      update(u: ViewUpdate) { if (u.viewportChanged) this.takeOver(); }
      private takeOver() {
        const { dom } = this.view;
        nextFrame(dom, () => collages.takeOverIn(dom));
      }
      destroy() { registry.delete(this.view); }
    }));
    setSettingsHandler((req) => {
      const file = (req.view && noteIn(req.view.state)?.file) ?? null;
      openSettingsPopover(this, { ...req, file });
    });
    this.register(() => { setSettingsHandler(null); closeSettingsPopover(); });
    this.registerEditorExtension(EditorView.updateListener.of(updateSettingsPopover));
    this.registerEvent(this.app.workspace.on("file-open", () => closeSettingsPopover()));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => closeSettingsPopover()));

    const parsed = parseTemplateList(defaultTemplates);
    parsed.errors.forEach((e) => console.warn(`Patchwork: default ${e}`));
    this.templates = parsed.templates;

    // A note with patchwork: false is marked, so features drawn by CSS alone (the height limit) skip it.
    this.registerMarkdownPostProcessor((el, ctx) => { el.toggleClass(NOTE_OFF_CLASS, isOffNote(ctx.frontmatter)); });
    this.registerEditorExtension(noteSwitchAttributes);
    // Live Preview keeps a collage's callout while its text is unchanged: when the note is turned off or
    // on, put its collages back as plain callouts or draw them again.
    this.registerEditorExtension(noteSwitchWatcher((view) => collages.redrawIn(view.dom)));
    // Reading view keeps how an unchanged section was drawn: redraw a note's when it is turned off or on.
    watchNoteSwitches(this);
    // Collage callouts and Reading view galleries share Obsidian's renderer, which also builds
    // Live Preview's callout widgets, so these post-processors cover both views.
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (isOffNote(ctx.frontmatter)) return;
      el.querySelectorAll<HTMLElement>(COLLAGE_CALLOUT).forEach((callout) => {
        cleanupWith(ctx)(callout, collages.attach(callout));
      });
    });
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (!this.settings.enabled || isOffNote(ctx.frontmatter)) return;
      const strict = strictLineBreaks(this.app);
      processGalleries(el, {
        // The note's own gallery settings (its properties) over the plugin's.
        settings: withNoteGallery(this.settings, noteGalleryOverrides(ctx.frontmatter)),
        strictLineBreaks: strict,
        addCleanup: cleanupWith(ctx),
      });
    });
    // Floated pictures (pw:float): opt-in per picture, so not tied to the auto-gallery switch. Registered
    // after the galleries on purpose: Obsidian runs post-processors in the order they are registered, and
    // a picture the gallery post-processor has wrapped into a gallery is then skipped here.
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (isOffNote(ctx.frontmatter)) return;
      processFloats(el, { settings: this.settings, addCleanup: cleanupWith(ctx) });
    });
    const floats = floatWrapField(() => this.settings);
    this.registerEditorExtension([floats, floatPlugin(() => this.settings, floats), floatWrapMeasure(floats), floatWrapKeys(floats)]);
    // Lightbox: capture phase, so it runs before Obsidian's own in-place image zoom.
    // Popout windows have their own document: wire up each one, now and as they open.
    // Picture menu: Patchwork's items in Obsidian's own menu on a picture in the editor. The window
    // listener, which runs before Obsidian's, remembers which picture was right-clicked.
    const onPictureContext = registerPictureMenu(this.app, (ref) => this.registerEvent(ref), () => this.settings, (id) => this.templates.find((t) => t.id === id)?.count);
    const watched = new Set<Document>();
    const watch = (doc: Document) => {
      if (watched.has(doc)) return;
      watched.add(doc);
      if (doc.defaultView) this.registerDomEvent(doc.defaultView, "contextmenu", onPictureContext, true);
      this.registerDomEvent(doc, "click", handleImageClick, true);
      this.registerDomEvent(doc, "keydown", handleImageKey);
      this.applyVariables(doc);
    };
    watch(window.document);
    this.app.workspace.onLayoutReady(() => this.documents().forEach(watch));
    this.registerEvent(this.app.workspace.on("window-open", (_w, win) => watch(win.document)));
    this.registerEvent(this.app.workspace.on("window-close", (_w, win) => { watched.delete(win.document); }));
    this.register(() => watched.forEach((doc) => this.removeVariables(doc)));
    this.register(closeLightbox);
    this.registerEditorExtension(galleryField(this.app, () => this.settings));
    this.registerEditorExtension(collageField(this.app));
    // A gallery holds the file each picture's link points at, which can change while the note does not:
    // a picture arrives after the note (sync) or is created, moved or deleted, after which Obsidian
    // matches links to files anew ("resolved"), or its file is replaced ("modify", with no "resolved").
    const reread = () => this.editors.forEach(rereadGalleries);
    this.registerEvent(this.app.metadataCache.on("resolved", reread));
    this.registerEvent(this.app.vault.on("modify", (file) => { if (isImagePath(file.path)) reread(); }));

    // The editor dialog and the Picture dialog: the toolbar, picture menu and drops ask the bridge, the
    // commands ask `dialogs` directly, and either way only one of the two is open at a time. The update
    // listener keeps an open dialog pinned to its block as the note changes.
    const dialogs = new Dialogs(
      new EditPanelController(this.app, () => this.templates, () => this.settings, (order) => this.setTrayOrder(order)),
      new PictureDialogController(this.app, () => this.settings),
    );
    setEditHandler((ref) => dialogs.editBlock(ref.view, ref.pos));
    setPictureEditHandler((ref) => dialogs.editPicture(ref.view, ref.pos));
    setCollageDropHandler({ maxCount: () => dialogs.maxCollageCount(), open: (drop) => dialogs.collageDrop(drop) });
    this.registerEditorExtension(EditorView.updateListener.of((u) => dialogs.onUpdate(u)));
    this.register(() => { setEditHandler(null); setPictureEditHandler(null); setCollageDropHandler(null); dialogs.close(); });
    const closeIfLeft = () => dialogs.closeIfLeft();
    this.registerEvent(this.app.workspace.on("file-open", closeIfLeft));
    this.registerEvent(this.app.workspace.on("layout-change", closeIfLeft));
    this.registerEvent(this.app.workspace.on("active-leaf-change", closeIfLeft));
    // Closing the main window quits Obsidian, which saves the open notes in its own handler. Capturing goes first.
    this.registerDomEvent(window, "beforeunload", () => dialogs.beforeQuit(), true);
    registerCommands(this, dialogs);
    // Last, because it runs at once when Patchwork is turned on or updated in an open window, and it draws:
    // that needs the templates above, and the mark on the editors of notes that are off.
    // Obsidian tells editors and new cards of a plugin, but not the cards a canvas already holds.
    this.app.workspace.onLayoutReady(() => whenStyled(this, () => { updateCardEditors(this.app); this.applySettings(); }));
  }
}
