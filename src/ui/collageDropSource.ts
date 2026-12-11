// A collage a dragged picture was dropped onto (PAT-156), in the editor dialog. The dialog opens on a
// draft of the collage with the picture added last; the note is untouched until "Add to collage", which
// writes the collage and takes the picture out of its old place as one change, so one undo step. Cancel,
// Escape, Close or a click outside leave the note as it was.
import { App, Notice, TFile } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { addEmbeds, type TemplateCount } from "../core/arrange";
import { describeBlock } from "../core/block";
import { newHistory, record, redo, undo, type History } from "../core/draft";
import { embedForCollage } from "../core/embedEdit";
import type { EmbedSpan } from "../core/params";
import { moveIntoCollage, type CollageTarget } from "../core/drop";
import { textChange } from "../core/textChange";
import { type Galleries, type PictureRef } from "../core/noteLines";
import { PendingImages } from "./draftSource";
import { fileLink, type Block, type DraftPanelSource } from "./panelSource";
import { markdownViewFor, resolveImage } from "../obsidian";

const NOTE_CHANGED = "The note changed while the collage was open, so the picture was not moved.";

export interface CollageDrop {
  view: EditorView;
  /** The dragged picture. */
  at: PictureRef;
  galleries: Galleries;
  collage: CollageTarget;
}

export class CollageDropSource implements DraftPanelSource {
  readonly commitLabel = "Add to collage";
  readonly hint = "The picture moves here when you add it. Cancel leaves it where it was.";
  readonly canConvert = false;
  readonly askBeforeDiscard = false;
  readonly initialSelected: number;
  readonly cover: HTMLElement | null;
  readonly doc: Document;
  private file: TFile | null;
  /** The note as it was when the picture was dropped: Add writes only into that. */
  private before: string;
  /** The picture's embed as it goes into the collage. */
  private embed: string;
  private draft: History;
  private pending: PendingImages;

  constructor(private app: App, private drop: CollageDrop, countOf: TemplateCount) {
    const { view, at, collage } = drop;
    this.doc = view.dom.ownerDocument;
    this.cover = view.dom.closest<HTMLElement>(".workspace-leaf-content");
    this.file = markdownViewFor(app, view)?.file ?? null;
    this.before = view.state.doc.toString();
    this.pending = new PendingImages(app);
    const lines = this.before.split("\n");
    const span = describeBlock("collage", lines[at.line]).spans[at.index];
    this.embed = embedForCollage(span.text);
    const text = lines.slice(collage.startLine, collage.endLine + 1).join("\n");
    // Added last; a layout picked by hand that no longer fits the count switches to Auto.
    this.draft = newHistory(addEmbeds(text, [this.embed], null, countOf, null));
    this.initialSelected = this.read().spans.length - 1;
  }

  read(): Block { return describeBlock("collage", this.draft.present); }

  edit(fn: (text: string) => string): void { this.draft = record(this.draft, fn(this.draft.present)); }

  history(kind: "undo" | "redo"): void { this.draft = kind === "undo" ? undo(this.draft) : redo(this.draft); }

  pageWidth(): number { return Math.floor(this.drop.view.contentDOM.clientWidth); }

  sourcePath(): string { return this.file?.path ?? ""; }

  linkFor(file: TFile): string { return fileLink(this.app, file, this.sourcePath()); }

  fileFor(span: EmbedSpan): TFile | null {
    return this.pending.has(span.embed.target) ? null : resolveImage(this.app, span.embed.target, this.sourcePath());
  }

  imageSrc(span: EmbedSpan): string | null {
    const waiting = this.pending.url(span.embed.target);
    if (waiting) return waiting;
    const file = this.fileFor(span);
    return file ? this.app.vault.getResourcePath(file) : null;
  }

  /** Held in memory like a new block's, so Cancel leaves the vault as it was too. */
  async takeFiles(images: File[]): Promise<string[]> { return this.pending.take(images); }

  stillShown(): boolean {
    const dom = this.drop.view.dom;
    return dom.isConnected && dom.offsetParent !== null && (markdownViewFor(this.app, this.drop.view)?.file ?? null) === this.file;
  }

  discardedNotice(): string | null { return "The picture was not added to the collage: its note was closed."; }

  /**
   * Write the collage and take the picture out of its old place, as one editor change. Nothing is
   * written if the note changed since the drop (a sync, another pane): the dialog closes with a notice.
   */
  async commit(stillOpen: () => boolean): Promise<boolean> {
    const view = this.drop.view;
    const changed = () => view.state.doc.toString() !== this.before;
    // Checked before any image is saved, and again after, as saving takes a moment.
    if (changed()) { new Notice(NOTE_CHANGED); return true; }
    const { text, spans } = this.read();
    // Images saved for the draft are deleted again if the dialog went or the note changed meanwhile (PAT-161).
    let changedMeanwhile = false;
    const collage = await this.pending.save(text, spans, this.sourcePath(), () => {
      if (!stillOpen()) return "The picture was not added to the collage: its note was closed.";
      if (changed()) { changedMeanwhile = true; return NOTE_CHANGED; }
      return null;
    });
    if (collage === null) return changedMeanwhile;
    const after = moveIntoCollage(this.before.split("\n"), this.drop.at, this.drop.galleries, this.drop.collage, collage, this.embed);
    const change = after && textChange(this.before, after.join("\n"));
    if (change) view.dispatch({ changes: change, userEvent: "move.drop" });
    return true;
  }

  focusNote(): void { this.drop.view.focus(); }

  dispose(): void { this.pending.dispose(); }
}
