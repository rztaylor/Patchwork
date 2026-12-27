// Every lookup Patchwork makes in Obsidian beyond its plain public API, in one place. The ones marked
// "not public" read parts of Obsidian it does not document; each is guarded, so if Obsidian changes
// them the feature that uses it falls back quietly instead of throwing.
import { type App, type Editor, MarkdownRenderChild, type MarkdownPostProcessorContext, MarkdownView, type Menu, Platform, type Plugin, TFile, requireApiVersion } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { addressOutsideVault, hasInvertFlag, type ImageEmbed, targetFile } from "./core/embed";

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
