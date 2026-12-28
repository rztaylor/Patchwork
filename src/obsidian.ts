// Every lookup Patchwork makes in Obsidian beyond its plain public API, in one place. The ones marked
// "not public" read parts of Obsidian it does not document; each is guarded, so if Obsidian changes
// them the feature that uses it falls back quietly instead of throwing.
import { type App, Component, type Editor, editorInfoField, FileView, MarkdownRenderChild, type MarkdownPostProcessorContext, MarkdownView, type Menu, Platform, type Plugin, TFile, type View, requireApiVersion } from "obsidian";
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { addressOutsideVault, hasInvertFlag, type ImageEmbed, targetFile } from "./core/embed";
import { goFirst } from "./core/goFirst";

/** The CodeMirror view inside an Obsidian editor, or null. Not public: Obsidian's `Editor` wraps it as `cm`. */
export function editorView(editor: Editor): EditorView | null {
  try {
    const cm = (editor as unknown as { cm?: EditorView }).cm;
    return cm && typeof cm === "object" && "contentDOM" in cm ? cm : null;
  } catch {
    return null;
  }
}

interface ViewportParts {
  state: EditorState;
  getViewport(bias: number, target: unknown): { from: number; to: number };
  lineBlockAt(pos: number): { top: number };
}

/**
 * Make an editor draw from an earlier line than it would. The editor draws only the lines near the part on
 * screen; `earlier` gets the position it means to draw from and gives the one to draw from instead. Not
 * public: CodeMirror's own view state works this out. Does nothing if CodeMirror changes it. Returns the undo.
 */
export function drawFrom(view: EditorView, earlier: (from: number, state: EditorState, topOf: (pos: number) => number) => number): () => void {
  const nothing = () => { /* nothing to undo */ };
  try {
    const parts = (view as unknown as { viewState?: ViewportParts }).viewState;
    if (typeof parts?.getViewport !== "function" || typeof parts.lineBlockAt !== "function") return nothing;
    const own = parts.getViewport.bind(parts);
    const ours: ViewportParts["getViewport"] = (bias, target) => {
      const drawn = own(bias, target);
      try {
        const from = earlier(drawn.from, parts.state, (pos) => parts.lineBlockAt(pos).top);
        // The same kind of object, so its own methods still work.
        return from < drawn.from ? Object.assign(Object.create(Object.getPrototypeOf(drawn) as object), drawn, { from }) as typeof drawn : drawn;
      } catch {
        return drawn;
      }
    };
    parts.getViewport = ours;
    return () => { if (parts.getViewport === ours) parts.getViewport = own; };
  } catch {
    return nothing;
  }
}

/** Obsidian's "Strict line breaks" editor option. Not public: read from the vault config; false if unavailable. */
export function strictLineBreaks(app: App): boolean {
  try {
    return !!(app.vault as unknown as { getConfig?: (key: string) => unknown }).getConfig?.("strictLineBreaks");
  } catch {
    return false;
  }
}

/** Open Obsidian's settings at this plugin's tab. Not public; does nothing if unavailable. */
export function openPluginSettings(app: App, pluginId: string): void {
  try {
    const setting = (app as unknown as { setting?: { open?: () => void; openTabById?: (id: string) => void } }).setting;
    setting?.open?.();
    setting?.openTabById?.(pluginId);
  } catch {
    /* ignore */
  }
}

/**
 * Put `section` ahead of a menu's destructive section ("danger", for example Delete), so its items do
 * not end up below them. Not public: a menu keeps its sections in order and adds one it has not seen
 * last, which from Obsidian 1.16 is after "danger" in the image menu (PAT-211). Does nothing when the
 * menu has no "danger" section yet, as before 1.16, or if Obsidian changes this: its own order stands.
 */
export function sectionBeforeDanger(menu: Menu, section: string): void {
  try {
    const sections = (menu as unknown as { sections?: unknown }).sections;
    if (!Array.isArray(sections) || sections.includes(section)) return;
    const danger = sections.indexOf("danger");
    if (danger >= 0) sections.splice(danger, 0, section);
  } catch {
    /* ignore */
  }
}

/** The vault file an image link points at, as seen from the note at `sourcePath`, or null. */
export function resolveImage(app: App, target: string, sourcePath: string): TFile | null {
  const f = app.metadataCache.getFirstLinkpathDest(targetFile(target), sourcePath);
  return f instanceof TFile ? f : null;
}

/** The address a picture in the note at `sourcePath` loads from: its vault file's, or its own on the web; null for a missing file. */
export function pictureSrc(app: App, embed: ImageEmbed, sourcePath: string): string | null {
  const outside = addressOutsideVault(embed, Platform.resourcePathPrefix);
  if (outside !== null) return outside;
  const file = resolveImage(app, embed.target, sourcePath);
  return file ? app.vault.getResourcePath(file) : null;
}

/** On a picture Patchwork draws itself: Obsidian would invert it in dark mode. styles.css does the inverting. */
export const INVERT_CLASS = "patchwork-invert";

/** True if Obsidian inverts this image link's picture in dark mode: the `#invert` flag, from Obsidian 1.16. */
export function invertsInDark(target: string): boolean {
  return hasInvertFlag(target) && requireApiVersion("1.16.0");
}

/** Mark, or unmark, a picture Patchwork draws itself as one Obsidian would invert in dark mode. */
export function markInverted(img: HTMLElement, target: string): void {
  img.classList.toggle(INVERT_CLASS, invertsInDark(target));
}

/** The note view that holds a CodeMirror editor, or null (for example once its tab has closed). */
export function markdownViewFor(app: App, view: EditorView): MarkdownView | null {
  for (const leaf of app.workspace.getLeavesOfType("markdown")) {
    const v = leaf.view;
    if (v instanceof MarkdownView && v.containerEl.contains(view.dom)) return v;
  }
  return null;
}

/**
 * The view of the tab that shows the editor `view`: a note, or a canvas with the note in one of its cards, whose
 * editor is in a frame of its own. Null once the tab has closed.
 */
export function tabViewFor(app: App, view: EditorView): View | null {
  let el: Element = view.dom;
  for (let frame; (frame = el.ownerDocument.defaultView?.frameElement);) el = frame;
  let found: View | null = null;
  app.workspace.iterateAllLeaves((leaf) => { if (leaf.view.containerEl.contains(el)) found = leaf.view; });
  return found;
}

/**
 * Run `fn` once, when the note in `editor` is about to leave it, while that can still be changed: the tab, whose view
 * is `tab`, closes, goes on to another file or changes to Reading view. Obsidian writes the note to its file right
 * after, and shows that text (PAT-261). Its events for this come too late, so this takes part in it: as a child of
 * the view (unloaded before the view's own parts when it closes), and in front of what it calls for the other two.
 * Returns what stops it.
 */
export function beforeNoteLeaves(tab: View, editor: EditorView, fn: () => void): () => void {
  let on = true;
  const leaving = () => {
    if (!on) return;
    on = false;
    // Whatever goes wrong here must not keep Obsidian from closing and saving the note.
    try { fn(); } catch (err) { console.error("Patchwork: the last change was not saved", err); }
  };
  const child = new Component();
  child.onunload = leaving;
  tab.addChild(child);
  const undo: (() => void)[] = [];
  if (tab instanceof FileView) undo.push(goFirst(tab, "onUnloadFile", leaving));
  if (tab instanceof MarkdownView) {
    // Also for a tab that goes back to a note it showed in Reading view: that changes over before it unloads the file.
    undo.push(goFirst(tab, "setState", (state: unknown) => {
      if ((state as { mode?: unknown } | null)?.mode === "preview") leaving();
    }));
  } else {
    // A canvas card has a preview of its own (not public).
    const card = editor.state.field(editorInfoField, false) as { showPreview?: (...args: unknown[]) => unknown } | undefined;
    if (typeof card?.showPreview === "function") undo.push(goFirst(card as Required<typeof card>, "showPreview", leaving));
  }
  return () => { on = false; tab.removeChild(child); undo.forEach((fn) => fn()); };
}

/** Whether another tab has the note of `view` open with changes that have not reached `view` yet. */
export function changedInOtherTab(app: App, view: MarkdownView): boolean {
  const text = view.getViewData();
  return app.workspace.getLeavesOfType("markdown").some(({ view: other }) =>
    other !== view && other instanceof MarkdownView && other.file === view.file && other.getViewData() !== text);
}

/** Draw every open Reading view again (or only those of the note at `path`), so they pick up a change. */
export function rerenderReadingViews(app: App, path?: string): void {
  for (const leaf of app.workspace.getLeavesOfType("markdown")) {
    const view = leaf.view;
    if (view instanceof MarkdownView && (path === undefined || view.file?.path === path)) view.previewMode?.rerender(true);
  }
}

/** What Patchwork reads of a canvas card. Not public: its `child` is a note as Obsidian embeds it. */
interface CanvasCard {
  child?: {
    /** Its Reading view. */
    previewMode?: { renderer?: { getScroll?: () => number | null; rerender?: (full: boolean) => void; applyScrollDelayed?: (scroll: number) => void } };
    /** Its editor, while the card is edited. */
    editMode?: { updateOptions?: () => void } | null;
  };
}

/**
 * Draw every card of the open canvases again, also those a canvas keeps off the page (out of view or zoomed far
 * out), and give the editor of a card being edited the plugins' current editor extensions. Obsidian does both for
 * notes only when a plugin is turned on. A card keeps its text and where it is scrolled to. A card that holds no
 * note is left as it is. Not public, see `CanvasCard`.
 */
export function refreshCanvasCards(app: App): void {
  for (const leaf of app.workspace.getLeavesOfType("canvas")) {
    try {
      const nodes = (leaf.view as unknown as { canvas?: { nodes?: Map<string, CanvasCard> } }).canvas?.nodes;
      nodes?.forEach(({ child }) => {
        const reading = child?.previewMode?.renderer;
        const scroll = reading?.getScroll?.();
        reading?.rerender?.(true);
        if (scroll) reading?.applyScrollDelayed?.(scroll);
        child?.editMode?.updateOptions?.();
      });
    } catch {
      /* ignore */
    }
  }
}

/**
 * Run `fn` once Patchwork's stylesheet is on the page, now if it is. Obsidian adds it only after `onload` when a
 * plugin is turned on or updated in an open window. A note or card drawn before that is measured unstyled, too
 * tall, and Obsidian then leaves out what is below, as if it were far off the screen.
 */
export function whenStyled(plugin: Plugin, fn: () => void): void {
  // A variable styles.css sets on every window's body.
  const styled = () => !!getComputedStyle(window.document.body).getPropertyValue("--patchwork-block-margin");
  if (styled()) { fn(); return; }
  const added = new MutationObserver(() => {
    if (!styled()) return;
    added.disconnect();
    fn();
  });
  added.observe(window.document.head, { childList: true });
  plugin.register(() => added.disconnect());
}

/** Run `fn` when Obsidian unloads the rendered section holding `host` (a post-processor's cleanup). */
export function cleanupWith(ctx: MarkdownPostProcessorContext): (host: HTMLElement, fn: () => void) => void {
  return (host, fn) => {
    const child = new MarkdownRenderChild(host);
    child.onunload = fn;
    ctx.addChild(child);
  };
}
