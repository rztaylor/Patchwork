// Saving new images (from disk, paste or drop) into the vault, shared by Insert collage and the editor.
import { type App, Notice, TextFileView, type TFile } from "obsidian";
import { mentionsFile } from "../core/files";

/** A new image in the vault, and the path it was saved at: the user may rename it from then on. */
export interface SavedImage { file: TFile; path: string }

/**
 * Save an image into the vault's attachment folder, following the user's own attachment settings and
 * avoiding name clashes.
 */
export async function saveNewImage(app: App, name: string, data: File, sourcePath: string): Promise<SavedImage> {
  const path = await app.fileManager.getAvailablePathForAttachment(name, sourcePath);
  // Read through a Blob of the main window: one dropped or pasted in a popout is that window's, and reading it
  // directly never ends once the window has closed (PAT-245).
  const file = await app.vault.createBinary(path, await new Blob([data]).arrayBuffer());
  return { file, path: file.path };
}

/**
 * Give up on an action the images were saved for, saying `why`: they go back out of the vault, except any the
 * user has renamed, moved or linked to since. A spare file is better than a lost one.
 */
export async function discardImages(app: App, saved: SavedImage[], why: string): Promise<void> {
  const kept: string[] = [];
  for (const { file, path } of saved) {
    if (file.path !== path || isLinked(app, file)) { kept.push(file.name); continue; }
    try { await app.fileManager.trashFile(file); } catch { /* best effort */ }
  }
  const stays = `${kept.join(", ")} ${kept.length === 1 ? "stays" : "stay"} in your vault.`;
  new Notice(kept.length ? `${why.replace(/\.$/, "")}. ${stays}` : why);
}

/** Whether a link to `file` is indexed, or its name is in an open note or canvas, whose newest text may not be indexed yet. */
function isLinked(app: App, file: TFile): boolean {
  if (Object.values(app.metadataCache.resolvedLinks).some((links) => links[file.path])) return true;
  let found = false;
  app.workspace.iterateAllLeaves(({ view }) => {
    if (found || !(view instanceof TextFileView)) return;
    // Another plugin's view may fail to give its text. Then the file is kept.
    try { found = mentionsFile(view.getViewData(), file.name); } catch { found = true; }
  });
  return found;
}
