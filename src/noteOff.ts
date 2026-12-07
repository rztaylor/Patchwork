// Turning Patchwork off for one note: `patchwork: false` in its properties. Reads and writes that
// property, and watches which notes are off. Reading view re-renders only the sections whose text
// changed, so a collage's section keeps how it was drawn: when a note is turned off or on, its open
// Reading views are rendered again. (Live Preview's side is `livePreview/noteSwitch.ts`.)
import { MarkdownView, type App, type Plugin, type TFile } from "obsidian";
import { NOTE_OFF_KEY, isOffProperties } from "./core/noteSettings";

/** Whether a note's parsed properties turn Patchwork off (`patchwork: false`, `no` or `off`). */
export function isOffNote(frontmatter: unknown): boolean {
  return typeof frontmatter === "object" && isOffProperties(frontmatter as Record<string, unknown> | null);
}

/** Whether Patchwork is on for a note (always, for no note). */
export function noteEnabled(app: App, file: TFile | null): boolean {
  return !file || !isOffNote(app.metadataCache.getFileCache(file)?.frontmatter);
}

/** Turn Patchwork off or on for one note by writing or removing `patchwork: false` in its properties. */
export async function setNoteEnabled(app: App, file: TFile, enabled: boolean): Promise<void> {
  await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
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
  plugin.registerEvent(app.metadataCache.on("changed", (file, _data, cache) => {
    const off = isOffNote(cache.frontmatter);
    const before = offNotes.has(file.path);
    if (off) offNotes.add(file.path); else offNotes.delete(file.path);
    if (off === before) return;
    for (const leaf of app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (view instanceof MarkdownView && view.file?.path === file.path) view.previewMode?.rerender(true);
    }
  }));
}
