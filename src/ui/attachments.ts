// Saving new images (from disk, paste or drop) into the vault, shared by Insert collage and the editor.
import { App, TFile } from "obsidian";

/**
 * Save an image into the vault's attachment folder, following the user's own attachment settings and
 * avoiding name clashes. Returns the new file.
 */
export async function saveNewImage(app: App, name: string, data: File, sourcePath: string): Promise<TFile> {
  const path = await app.fileManager.getAvailablePathForAttachment(name, sourcePath);
  return app.vault.createBinary(path, await data.arrayBuffer());
}

/** Move files that were written for an action that then failed back out of the vault. */
export async function discardImages(app: App, files: TFile[]): Promise<void> {
  for (const f of files) {
    try { await app.fileManager.trashFile(f); } catch { /* best effort */ }
  }
}
