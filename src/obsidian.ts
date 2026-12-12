// Every lookup Patchwork makes in Obsidian beyond its plain public API, in one place. The ones marked
// "not public" read parts of Obsidian it does not document; each is guarded, so if Obsidian changes
// them the feature that uses it falls back quietly instead of throwing.
import { type App, type Editor, MarkdownRenderChild, type MarkdownPostProcessorContext, MarkdownView, TFile } from "obsidian";
import type { EditorView } from "@codemirror/view";

/** The CodeMirror view inside an Obsidian editor, or null. Not public: Obsidian's `Editor` wraps it as `cm`. */
export function editorView(editor: Editor): EditorView | null {
  try {
    const cm = (editor as unknown as { cm?: EditorView }).cm;
    return cm && typeof cm === "object" && "contentDOM" in cm ? cm : null;
  } catch {
    return null;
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

/** The vault file an image link points at, as seen from the note at `sourcePath`, or null. */
export function resolveImage(app: App, target: string, sourcePath: string): TFile | null {
  let name = target;
  try { name = decodeURI(target); } catch { /* keep as written */ }
  const f = app.metadataCache.getFirstLinkpathDest(name, sourcePath);
  return f instanceof TFile ? f : null;
}

/** The note view that holds a CodeMirror editor, or null (for example once its tab has closed). */
export function markdownViewFor(app: App, view: EditorView): MarkdownView | null {
  for (const leaf of app.workspace.getLeavesOfType("markdown")) {
    const v = leaf.view;
    if (v instanceof MarkdownView && v.containerEl.contains(view.dom)) return v;
  }
  return null;
}

/** Run `fn` when Obsidian unloads the rendered section holding `host` (a post-processor's cleanup). */
/** Draw every open Reading view again (or only those of the note at `path`), so they pick up a change. */
export function rerenderReadingViews(app: App, path?: string): void {
  for (const leaf of app.workspace.getLeavesOfType("markdown")) {
    const view = leaf.view;
    if (view instanceof MarkdownView && (path === undefined || view.file?.path === path)) view.previewMode?.rerender(true);
  }
}

export function cleanupWith(ctx: MarkdownPostProcessorContext): (host: HTMLElement, fn: () => void) => void {
  return (host, fn) => {
    const child = new MarkdownRenderChild(host);
    child.onunload = fn;
    ctx.addChild(child);
  };
}
