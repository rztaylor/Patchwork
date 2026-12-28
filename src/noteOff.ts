// Turning Patchwork off for one note: `patchwork: false` in its properties. Reads and writes that
// property, answers whether Patchwork may act in a note, and watches which notes are off. Reading view re-renders only the sections whose text
// changed, so a collage's section keeps how it was drawn: when a note is turned off or on, its open
// Reading views, on canvas cards too, are rendered again. (Live Preview's side is `livePreview/noteSwitch.ts`.)
import type { App, Plugin, TFile } from "obsidian";
import { reloadCards, rerenderReadingViews } from "./obsidian";
import { writeProperties } from "./properties";
import { NOTE_OFF_KEY, isDisabledByFrontmatter, isOffProperties } from "./core/noteSettings";

/** Whether a note's parsed properties turn Patchwork off (`patchwork: false`, `no` or `off`). */
export function isOffNote(frontmatter: unknown): boolean {
  return typeof frontmatter === "object" && isOffProperties(frontmatter as Record<string, unknown> | null);
}

/** Whether Patchwork is on for a note by its parsed properties (always, for no note). */
export function noteEnabled(app: App, file: TFile | null): boolean {
  return !file || !isOffNote(app.metadataCache.getFileCache(file)?.frontmatter);
}

/**
 * Whether Patchwork may act in a note that is open in an editor, given its lines as the editor holds
 * them. The picture menu, the commands at the cursor and the dialogs all ask here, so an action is
 * never offered one way and refused another. It goes by the text, as Live Preview's drawing does, and
 * so follows an edit at once: the parsed properties (`noteEnabled`) are read again only a moment after
 * an edit, and are for where there is no editor (Reading view, the popover's switch).
 */
export function mayActIn(lines: readonly string[]): boolean {
  return !isDisabledByFrontmatter(lines);
}

/** Turn Patchwork off or on for one note by writing or removing `patchwork: false` in its properties. False if that failed. */
export function setNoteEnabled(app: App, file: TFile, enabled: boolean): Promise<boolean> {
  return writeProperties(app, file, (fm) => {
    // Turning on removes the property whatever its case or value (`Patchwork: no` included).
    for (const k of Object.keys(fm)) if (k.toLowerCase() === NOTE_OFF_KEY) delete fm[k];
    if (!enabled) fm[NOTE_OFF_KEY] = false;
  });
}

/** Keep track of the notes that are off, and render a note's Reading views again when it switches. */
export function watchNoteSwitches(plugin: Plugin): void {
  const { app } = plugin;
  const offNotes = new Set<string>();
  app.workspace.onLayoutReady(() => {
    for (const f of app.vault.getMarkdownFiles()) {
      if (isOffNote(app.metadataCache.getFileCache(f)?.frontmatter)) offNotes.add(f.path);
    }
  });
  plugin.registerEvent(app.vault.on("rename", (f, oldPath) => {
    if (offNotes.delete(oldPath)) offNotes.add(f.path);
  }));
  plugin.registerEvent(app.metadataCache.on("changed", (file, data, cache) => {
    const off = isOffNote(cache.frontmatter);
    const before = offNotes.has(file.path);
    if (off) offNotes.add(file.path); else offNotes.delete(file.path);
    if (off === before) return;
    reloadCards(app, file, data, cache);
    rerenderReadingViews(app, file.path);
  }));
}
