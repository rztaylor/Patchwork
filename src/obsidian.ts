// Every lookup Patchwork makes in Obsidian beyond its plain public API, in one place. The ones marked
// "not public" read parts of Obsidian it does not document; each is guarded, so if Obsidian changes
// them the feature that uses it falls back quietly instead of throwing.
import { type App, type Editor, MarkdownRenderChild, type MarkdownPostProcessorContext, MarkdownView, type Menu, TFile, requireApiVersion } from "obsidian";
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { hasInvertFlag, targetFile } from "./core/params";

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
