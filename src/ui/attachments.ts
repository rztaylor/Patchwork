// Saving new images (from disk, paste or drop) into the vault, shared by Insert collage and the editor.
import { type App, MarkdownView, Notice, type TFile } from "obsidian";

/** A new image in the vault, and the path it was saved at: the user may rename it from then on. */
export interface SavedImage { file: TFile; path: string }

/**
 * Save an image into the vault's attachment folder, following the user's own attachment settings and
 * avoiding name clashes.
 */
export async function saveNewImage(app: App, name: string, data: File, sourcePath: string): Promise<SavedImage> {
  const path = await app.fileManager.getAvailablePathForAttachment(name, sourcePath);
  const file = await app.vault.createBinary(path, await data.arrayBuffer());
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

/** Whether a note links to `file`: as Obsidian has indexed it, or in an open note's text, which may be newer. */
function isLinked(app: App, file: TFile): boolean {
  if (Object.values(app.metadataCache.resolvedLinks).some((links) => links[file.path])) return true;
  const names = [file.name, encodeURI(file.name)];
  return app.workspace.getLeavesOfType("markdown").some(({ view }) =>
    view instanceof MarkdownView && names.some((name) => view.editor.getValue().includes(name)));
}
