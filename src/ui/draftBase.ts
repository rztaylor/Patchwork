// What the two drafts the editor dialog edits share (PAT-166): a new collage or gallery (draftSource.ts)
// and a collage a picture was dropped onto (collageDropSource.ts). The block's text has its own undo
// history, and images from outside the vault wait in memory (pendingImages.ts) until the draft is written.
import type { App, TFile } from "obsidian";
import { newHistory, record, redo, undo, type History } from "../core/draft";
import type { EmbedSpan } from "../core/params";
import { PendingImages } from "./pendingImages";
import { resolveImage } from "../obsidian";

export abstract class DraftBase {
  protected draft: History = newHistory("");
  protected pending: PendingImages;

  constructor(protected app: App, protected file: TFile | null) {
    this.pending = new PendingImages(app);
  }

  edit(fn: (text: string) => string): void { this.draft = record(this.draft, fn(this.draft.present)); }

  history(kind: "undo" | "redo"): void { this.draft = kind === "undo" ? undo(this.draft) : redo(this.draft); }

  sourcePath(): string { return this.file?.path ?? ""; }

  fileFor(span: EmbedSpan): TFile | null {
    return this.pending.has(span.embed.target) ? null : resolveImage(this.app, span.embed.target, this.sourcePath());
  }

  imageSrc(span: EmbedSpan): string | null {
    const waiting = this.pending.url(span.embed.target);
    if (waiting) return waiting;
    const file = this.fileFor(span);
    return file ? this.app.vault.getResourcePath(file) : null;
  }

  /** Held in memory; they are saved only when the draft is written, so Cancel leaves the vault as it was. */
  async takeFiles(images: File[]): Promise<string[]> { return this.pending.take(images); }

  dispose(): void { this.pending.dispose(); }
}
