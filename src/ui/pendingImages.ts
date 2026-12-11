// Images from the device, paste or drop that a draft (a new block, or a collage a picture was dropped
// onto) holds in memory under a stand-in link, until the draft is written into the note (then they are
// saved into the vault) or thrown away.
import { type App, Notice, type TFile } from "obsidian";
import { pendingTarget, resolvePending } from "../core/draft";
import { nameForNewImage } from "../core/files";
import type { EmbedSpan } from "../core/params";
import { discardImages, saveNewImage } from "./attachments";
import { fileLink } from "./panelSource";

interface Pending { file: File; name: string; url: string }

/**
 * Images from the device, paste or drop that a draft holds in memory under a stand-in link, until the
 * draft is written into the note (then they are saved into the vault) or thrown away.
 */
export class PendingImages {
  private pending = new Map<string, Pending>();
  private count = 0;

  constructor(private app: App) {}

  has(target: string): boolean { return this.pending.has(target); }
  url(target: string): string | null { return this.pending.get(target)?.url ?? null; }

  /** Stand-in embeds for the images, held until save(). */
  take(images: File[]): string[] {
    const now = new Date();
    return images.map((file) => {
      const name = nameForNewImage(file, now);
      const target = pendingTarget(++this.count, name);
      this.pending.set(target, { file, name, url: URL.createObjectURL(file) });
      return `![[${target}]]`;
    });
  }

  /**
   * Save the images `text` still uses and return it with their real links, or null (with a notice, and
   * nothing left in the vault) if that could not be done or `cancel`, asked once they are saved, gives a
   * reason to stop (the dialog has gone, or the note changed): that reason is the notice.
   */
  async save(text: string, spans: EmbedSpan[], sourcePath: string, cancel: () => string | null): Promise<string | null> {
    const created: TFile[] = [];
    const links = new Map<string, string>();
    try {
      for (const { embed } of spans) {
        const waiting = this.pending.get(embed.target);
        if (!waiting || links.has(embed.target)) continue;
        const saved = await saveNewImage(this.app, waiting.name, waiting.file, sourcePath);
        created.push(saved);
        links.set(embed.target, fileLink(this.app, saved, sourcePath));
      }
    } catch (err) {
      // Do not leave half the images behind.
      await discardImages(this.app, created);
      new Notice(`Could not save an image: ${(err as Error).message}`);
      return null;
    }
    const reason = cancel();
    if (reason !== null) {
      await discardImages(this.app, created);
      new Notice(reason);
      return null;
    }
    return resolvePending(text, links);
  }

  dispose(): void { this.pending.forEach((p) => URL.revokeObjectURL(p.url)); }
}
