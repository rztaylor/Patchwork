// Writing a note's properties: every change Patchwork makes to them goes through here, so one that fails is always said.
import { type App, Notice, type TFile } from "obsidian";
import { saveCards } from "./obsidian";

/**
 * Change a note's properties with `change`. Obsidian refuses to when they have a mistake in them, such as a missing
 * bracket: then nothing is written, a notice says why, and the answer is false.
 */
export async function writeProperties(app: App, file: TFile, change: (properties: Record<string, unknown>) => void): Promise<boolean> {
  try {
    await saveCards(app, file);
    await app.fileManager.processFrontMatter(file, change);
    return true;
  } catch (err) {
    const { name, message } = err as Error;
    new Notice(name === "YAMLParseError"
      ? "Patchwork could not save this change, because the note's properties have a mistake in them. Correct them in Source mode, then try again."
      : `Patchwork could not save this change to the note's properties: ${message}`, 8000);
    return false;
  }
}
