// A collage a dragged picture was dropped onto (PAT-156), in the editor dialog. The dialog opens on a
// draft of the collage with the picture added last; the note is untouched until "Add to collage", which
// writes the collage and takes the picture out of its old place as one change, so one undo step. Cancel,
// Escape, Close or a click outside leave the note as it was.
import { type App, Notice, type TFile } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { addEmbeds, type TemplateCount } from "../core/arrange";
import { describeBlock } from "../core/block";
import { removeStrayCollageHeaders } from "../core/convert";
import { newHistory } from "../core/draft";
import { embedForCollage } from "../core/embedEdit";
import { moveIntoCollage, type CollageTarget } from "../core/drop";
import { PICTURE_DROP, textChange } from "../core/textChange";
import type { NoteIndex } from "../core/noteIndex";
import { type Galleries, type PictureRef } from "../core/noteLines";
import { docIndex } from "../livePreview/docLines";
import { DraftBase } from "./draftBase";
import { fileLink, type Block, type DraftPanelSource } from "./panelSource";
import { markdownViewFor } from "../obsidian";

const NOTE_CHANGED = "The note changed while the collage was open, so the picture was not moved.";

export interface CollageDrop {
  view: EditorView;
  /** The dragged picture. */
  at: PictureRef;
  galleries: Galleries;
  collage: CollageTarget;
}

export class CollageDropSource extends DraftBase implements DraftPanelSource {
  readonly kind = "drop";
  readonly commitLabel = "Add to collage";
  readonly hint = "The picture moves here when you add it. Cancel leaves it where it was.";
  readonly canConvert = false;
  readonly forImages = false;
  readonly askBeforeDiscard = false;
  readonly initialSelected: number;
  readonly cover: HTMLElement | null;
  readonly doc: Document;
  /** The note as it was when the picture was dropped, as text and as read: Add writes only into that. */
  private before: string;
  private note: NoteIndex;
  /** The picture's embed as it goes into the collage. */
  private embed: string;

  constructor(app: App, private drop: CollageDrop, countOf: TemplateCount) {
    super(app, markdownViewFor(app, drop.view)?.file ?? null);
    const { view, at, collage } = drop;
    this.doc = view.dom.ownerDocument;
    this.cover = view.dom.closest<HTMLElement>(".workspace-leaf-content");
    this.before = view.state.doc.toString();
    this.note = docIndex(view.state.doc);
    const { lines } = this.note;
    const span = describeBlock("collage", lines[at.line]).spans[at.index];
    this.embed = embedForCollage(span.text);
    const text = removeStrayCollageHeaders(lines.slice(collage.startLine, collage.endLine + 1).join("\n"));
    // Added last; a layout picked by hand that no longer fits the count switches to Auto.
    this.draft = newHistory(addEmbeds(text, [this.embed], null, countOf, null));
    this.initialSelected = this.read().spans.length - 1;
  }

  noun(): "collage" { return "collage"; }

  read(): Block { return describeBlock("collage", this.draft.present); }

  pageWidth(): number { return Math.floor(this.drop.view.contentDOM.clientWidth); }

  linkFor(file: TFile): string { return fileLink(this.app, file, this.sourcePath()); }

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
    const after = moveIntoCollage(this.note, this.drop.at, this.drop.galleries, this.drop.collage, collage, this.embed);
    const change = after && textChange(this.before, after.join("\n"));
    if (change) view.dispatch({ changes: change, userEvent: PICTURE_DROP });
    return true;
  }

  focusNote(): void { this.drop.view.focus(); }
}
