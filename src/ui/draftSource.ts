// A new collage, gallery or single image in the editor dialog. The note and the vault are untouched until
// commit(): changes go to a draft with its own undo history, and images from outside the vault are held in memory.
import type { App, Editor, MarkdownView, TFile } from "obsidian";
import { buildCollageBlock } from "../core/collage";
import { buildGalleryBlock, draftBlock, draftKind, draftNoun, EMPTY_GALLERY, newHistory, type DraftNoun, type Placed } from "../core/draft";
import { describeBlock } from "../core/block";
import { findEmbedSpans, type EmbedSpan } from "../core/embed";
import { draftSelection, draftSelectionRange, planDraftInsert } from "../core/insertPlan";
import { editorIndex } from "../livePreview/docLines";
import { DraftBase } from "./draftBase";
import { fileLink, type Block, type DraftPanelSource } from "./panelSource";
import { pictureSrc } from "../obsidian";

/** What an insert command starts: "images" is a gallery draft that is named for the images in it. */
export type NewBlock = Block["kind"] | "images";

export class DraftSource extends DraftBase implements DraftPanelSource {
  readonly kind = "new";
  readonly hint = null;
  readonly canConvert = true;
  readonly askBeforeDiscard = true;
  readonly initialSelected = null;
  // The whole window, so the note cannot be left or changed by a stray click.
  readonly cover = null;
  readonly doc: Document;
  /** Opened by Insert images: its images can go in even with galleries turned off. */
  readonly forImages: boolean;
  /** The image embeds selected when the dialog opened, in order. */
  private sources: Placed[] = [];
  private selection = "";

  constructor(app: App, private editor: Editor, private view: MarkdownView, what: NewBlock, private galleriesOn: () => boolean) {
    super(app, view.file);
    this.forImages = what === "images";
    this.doc = view.containerEl.ownerDocument;
    const embeds: string[] = [];
    if (editor.getSelection().trim()) {
      const { from, to } = this.selectionRange();
      const { text, embeds: selected } = draftSelection(editorIndex(editor), from, to);
      this.selection = text;
      for (const e of selected) {
        const span = findEmbedSpans(e.text)[0];
        const found = span && pictureSrc(app, span.embed, this.sourcePath()) !== null;
        // An image that cannot be found stays where it is: its key matches nothing in the draft.
        this.sources.push({ key: found ? this.keyOf(span) : "", text: e.text });
        if (found) embeds.push(e.text);
      }
    }
    this.draft = newHistory(what === "collage" ? buildCollageBlock(null, embeds) : embeds.length ? buildGalleryBlock(embeds) : EMPTY_GALLERY);
  }

  get commitLabel(): string { return `Insert ${this.noun()}`; }

  noun(): DraftNoun {
    const b = this.read();
    return draftNoun(b.kind, b.spans.length, { galleries: this.galleriesOn(), images: this.forImages });
  }

  /** What tells an image from others: its vault file, or the address of one from the web. */
  private keyOf(span: EmbedSpan): string { return this.fileFor(span)?.path ?? span.embed.target; }

  /** The selected range, widened to whole collages where it touches one. */
  private selectionRange() {
    const e = this.editor;
    return draftSelectionRange(editorIndex(e), e.getCursor("from"), e.getCursor("to"), !!e.getSelection());
  }

  pageWidth(): number { return Math.floor(this.view.contentEl.querySelector(".cm-content")?.clientWidth ?? 0); }

  read(): Block {
    const text = this.draft.present;
    return describeBlock(draftKind(text), text);
  }

  /** An image that was selected in the note keeps its text (caption, settings) when picked again. */
  linkFor(file: TFile): string {
    return this.sources.find((s) => s.key === file.path)?.text ?? fileLink(this.app, file, this.sourcePath());
  }

  stillShown(): boolean {
    const el = this.view.containerEl;
    return el.isConnected && el.offsetParent !== null && this.view.file === this.file;
  }

  discardedNotice(): string | null {
    if (!this.read().spans.length) return null;
    const noun = this.noun();
    return `The new ${noun} ${wasWere(noun)} discarded: its note was closed.`;
  }

  /**
   * Save the waiting images and write the block into the note, as one editor change. Returns false,
   * leaving the note and the vault as they were, if that could not be done.
   */
  async commit(stillOpen: () => boolean): Promise<boolean> {
    const { text, spans } = this.read();
    const noun = this.noun();
    const block = await this.pending.save(text, spans, this.sourcePath(), () => (stillOpen() ? null : `The ${noun} ${wasWere(noun)} not inserted: its note was closed.`));
    if (block === null) return false;
    this.write(draftBlock(block), spans);
    return true;
  }

  /** Write the block into the note as one editor change, as planDraftInsert decides. */
  private write(block: string, spans: EmbedSpan[]): void {
    const e = this.editor;
    const plan = planDraftInsert({
      note: editorIndex(e),
      from: e.getCursor("from"),
      to: e.getCursor("to"),
      selected: !!e.getSelection(),
      original: this.selection,
      block,
      sources: this.sources,
      placed: spans.map((s) => ({ key: this.keyOf(s), text: s.text })),
    });
    e.replaceRange(plan.insert, plan.from, plan.to);
  }

  focusNote(): void { this.editor.focus(); }
}

const wasWere = (noun: DraftNoun): string => (noun === "images" ? "were" : "was");
