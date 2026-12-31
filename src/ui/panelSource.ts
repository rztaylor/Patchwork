// What the editor dialog is editing: a block in the open note (here), or a draft that is not in the note yet
// (draftSource.ts, collageDropSource.ts). The dialog reads and rewrites the note only through this.
import { App, TFile, type View } from "obsidian";
import { EditorState } from "@codemirror/state";
import { EditorView, ViewUpdate } from "@codemirror/view";
import { blockAt, describeBlock, followChange, followHistory, startAfterReplace, type BlockInfo, type BlockLines } from "../core/block";
import { ensureEmbed } from "../core/collage";
import { removeStrayCollageHeaders } from "../core/convert";
import { followPictures } from "../core/followPictures";
import { nameForNewImage } from "../core/files";
import type { DraftNoun } from "../core/draft";
import type { NoteIndex } from "../core/noteIndex";
import { markScroll, restoreScroll } from "../core/scroll";
import { drawableEmbed, type EmbedSpan } from "../core/embed";
import type { PatchworkSettings } from "../core/settings";
import { OWN_EDIT, textChange } from "../core/textChange";
import { docIndex } from "../livePreview/docLines";
import { discardImages, saveNewImage, type SavedImage } from "./attachments";
import { beforeNoteLeaves, changedInOtherTab, noteIn, pictureSrc, resolveImage, tabViewFor } from "../obsidian";

/** The block the dialog edits, as core reads it. */
export type Block = BlockInfo;

export interface PanelSource {
  /**
   * What is being edited: a block in the note (`NoteSource`), a new block (`DraftSource`), or a collage a
   * picture was dropped onto (`CollageDropSource`). The last two are drafts (`DraftPanelSource`).
   */
  readonly kind: "note" | "new" | "drop";
  /** The note element the dialog covers, or null to cover the whole window. */
  readonly cover: HTMLElement | null;
  /**
   * The element of the note that says which window the note is in: the dialog is shown there, and goes along
   * when it changes (`followWindow`, which says what element will do).
   */
  readonly page: HTMLElement;
  /** Width of the note's text, for previewing gallery rows; 0 if it cannot be measured. */
  pageWidth(): number;
  read(): Block | null;
  /** Rewrite the block's text as one undo step. */
  edit(fn: (text: string) => string): void;
  history(kind: "undo" | "redo"): void;
  sourcePath(): string;
  /** The embed to write for a vault image. */
  linkFor(file: TFile): string;
  /** The picture's vault file; null when it is missing, or not in the vault (from the web, or not saved yet). */
  fileFor(span: EmbedSpan): TFile | null;
  /** The address the picture loads from; null for a missing file. */
  imageSrc(span: EmbedSpan): string | null;
  /**
   * Embeds for images from disk, paste or drop, or null if they could not be taken. `cancel` is asked after
   * anything slow: a reason not to go on (the dialog has gone, say) is shown, and the images are taken out of the vault again.
   */
  takeFiles(images: File[], cancel: () => string | null): Promise<string[] | null>;
  /** Whether the note this belongs to is still the one on screen. */
  stillShown(): boolean;
  /** Give the note the keyboard, with its cursor where it was, once the dialog has closed. */
  focusNote(): void;
  dispose(): void;
}

/** A block already in a note: every change is written at once, and the note may change from outside the dialog too. */
export interface NotePanelSource extends PanelSource {
  readonly kind: "note";
  readonly view: EditorView;
  /** Whether our editor still shows the same note (writing is only safe then). */
  sameNote(): boolean;
  /** Run `fn` when the note's tab is about to close, show another note or go to Reading view: writing is still safe then. Until `dispose`. */
  beforeLeaving(fn: () => void): void;
  /** Whether the note was changed in another tab and that is not here yet. */
  changedElsewhere(): boolean;
  /**
   * Keep to the block as the note changes. Returns where each of the block's pictures is now, null for one
   * that cannot be told for certain (followPictures).
   */
  onUpdate(u: ViewUpdate): (number | null)[];
  /** The whole note and the block's lines in it, for the rules in core that go by the lines around the block. */
  inNote(): { note: NoteIndex; block: BlockLines } | null;
  /** Write the note's lines as one of those rules gives them, as one undo step. The block may only be changed, not moved. */
  writeNote(lines: readonly string[]): void;
}

/**
 * A block the dialog edits as a draft, written into the note only on commit: a new collage, gallery or single
 * image (draftSource.ts), or a collage a picture was dropped onto (collageDropSource.ts, PAT-156).
 */
export interface DraftPanelSource extends PanelSource {
  readonly kind: "new" | "drop";
  read(): Block;
  /** The footer's commit button, and what it says while saving. */
  readonly commitLabel: string;
  /** What committing writes now: the dialog's title follows it. */
  noun(): DraftNoun;
  /** Opened by Insert images, so it may be a gallery draft while galleries are turned off. */
  readonly forImages: boolean;
  /** A note shown under the preview whatever is selected; null for none. */
  readonly hint: string | null;
  /** Whether the draft can be turned into a gallery or collage. */
  readonly canConvert: boolean;
  /** Whether closing asks before a draft with images is thrown away. */
  readonly askBeforeDiscard: boolean;
  /** The image selected when the dialog opens. */
  readonly initialSelected: number | null;
  /** What to say when the draft is thrown away because its note stopped being shown; null for nothing. */
  discardedNotice(): string | null;
  /** Write the draft into the note. False leaves the dialog open, with the note as it was. */
  commit(stillOpen: () => boolean): Promise<boolean>;
}

/** What the editor dialog can be opened on; its `kind` says which. */
export type EditorSource = NotePanelSource | DraftPanelSource;

/**
 * Where a block open at `pos` is after an editor update: the one rule the editor dialog and the settings
 * popover follow their block by. Null when an Undo or Redo took it away.
 */
export function followUpdate(u: ViewUpdate, pos: number, sameLine: boolean): number | null {
  if (!u.docChanged) return pos;
  const follow = u.transactions.some((t) => t.isUserEvent("undo") || t.isUserEvent("redo")) ? followHistory : followChange;
  return follow(docIndex(u.startState.doc), pos, docIndex(u.state.doc), (p, assoc) => u.changes.mapPos(p, assoc), sameLine);
}

/** An embed of `file` for the note at `sourcePath`, in the user's own kind of link. Every link Patchwork writes for a file is made here. */
export function fileLink(app: App, file: TFile, sourcePath: string): string {
  return drawableEmbed(ensureEmbed(app.fileManager.generateMarkdownLink(file, sourcePath)));
}

/** A gallery or collage already in a note: every change is applied to the note at once. */
export class NoteSource implements NotePanelSource {
  readonly kind = "note";
  readonly cover: HTMLElement | null;
  readonly page: HTMLElement;
  /** The note being edited. The same editor view is reused when its tab opens another note. */
  private file: TFile | null;
  /** The tab's view, held on to because a tab that is closing is no longer found among the open ones. */
  private tab: View | null;
  private stopWaiting: (() => void) | null = null;

  constructor(
    private app: App,
    readonly view: EditorView,
    /** Where the block is; null once an Undo or Redo took it away. */
    private pos: number | null,
    private getSettings: () => PatchworkSettings,
  ) {
    this.page = view.scrollDOM;
    this.cover = view.dom.closest<HTMLElement>(".workspace-leaf-content");
    this.tab = tabViewFor(app, view);
    this.file = this.noteFile();
  }

  private noteFile(): TFile | null { return noteIn(this.view.state)?.file ?? null; }

  /** Not either once the note is deleted: what is written into its editor then goes nowhere. */
  sameNote(): boolean {
    return this.noteFile() === this.file && (!this.file || this.app.vault.getFileByPath(this.file.path) === this.file);
  }

  beforeLeaving(fn: () => void): void { if (this.tab) this.stopWaiting = beforeNoteLeaves(this.tab, this.view, fn); }

  changedElsewhere(): boolean { return changedInOtherTab(this.app, this.view); }

  stillShown(): boolean {
    return this.view.dom.isConnected && this.view.dom.offsetParent !== null && this.sameNote();
  }

  onUpdate(u: ViewUpdate): (number | null)[] {
    const was = this.locate(u.startState);
    if (this.pos !== null) this.pos = followUpdate(u, this.pos, this.getSettings().sameLine);
    return was ? followPictures(u.startState.doc.toString(), was, u.state.doc.toString(), this.locate(u.state)) : [];
  }

  /**
   * The block at our position. Collage headers left inside by joining two collages are left out of its text,
   * so they go with the first change made to the block, and reading it changes nothing.
   */
  private locate(state: EditorState = this.view.state): (Block & BlockLines & { note: NoteIndex; from: number; to: number }) | null {
    if (this.pos === null) return null;
    const doc = state.doc;
    const line = doc.lineAt(Math.min(this.pos, doc.length));
    const note = docIndex(doc);
    const found = blockAt(note, line.number - 1, this.getSettings().sameLine);
    if (!found) return null;
    const text = removeStrayCollageHeaders(found.text);
    const block = text === found.text ? found : { ...found, ...describeBlock(found.kind, text) };
    return { ...block, note, from: doc.line(found.startLine + 1).from, to: doc.line(found.endLine + 1).to };
  }

  read(): Block | null { return this.locate(); }

  pageWidth(): number { return Math.floor(this.view.contentDOM.clientWidth); }

  edit(fn: (text: string) => string): void {
    const b = this.locate();
    if (!b) return;
    const next = fn(b.text);
    if (next === b.text) return;
    this.view.dispatch({ changes: { from: b.from, to: b.to, insert: next }, userEvent: OWN_EDIT });
    // Our own edit: the block is the one just written, after any blank lines put in front of it.
    this.pos = startAfterReplace(b.from, next);
  }

  inNote(): { note: NoteIndex; block: BlockLines } | null {
    const b = this.locate();
    return b && { note: b.note, block: b };
  }

  writeNote(lines: readonly string[]): void {
    const b = this.locate();
    if (!b) return;
    const next = lines.join("\n");
    const changes = textChange(this.view.state.doc.toString(), next);
    if (!changes) return;
    // Only part of the block may change, so its start is what the note's own update is followed from.
    this.pos = b.from;
    this.view.dispatch({ changes, userEvent: OWN_EDIT });
    this.pos = startAfterReplace(b.from, next.slice(b.from));
  }

  history(kind: "undo" | "redo"): void {
    noteIn(this.view.state)?.editor?.[kind]();
  }

  sourcePath(): string { return this.noteFile()?.path ?? ""; }
  linkFor(file: TFile): string { return fileLink(this.app, file, this.sourcePath()); }
  fileFor(span: EmbedSpan): TFile | null { return resolveImage(this.app, span.embed.target, this.sourcePath()); }
  imageSrc(span: EmbedSpan): string | null { return pictureSrc(this.app, span.embed, this.sourcePath()); }

  /** Save the images into the vault at once. */
  async takeFiles(images: File[], cancel: () => string | null): Promise<string[] | null> {
    const sourcePath = this.sourcePath();
    const now = new Date();
    const created: SavedImage[] = [];
    try {
      for (const f of images) created.push(await saveNewImage(this.app, nameForNewImage(f, now), f, sourcePath));
    } catch (err) {
      await discardImages(this.app, created, `Could not save an image: ${(err as Error).message}`);
      return null;
    }
    // Saving takes a moment: the dialog may have closed, or the note changed, meanwhile.
    const reason = cancel();
    if (reason !== null) {
      await discardImages(this.app, created, reason);
      return null;
    }
    return created.map(({ file }) => this.linkFor(file));
  }

  /** The note stays scrolled where it is: the cursor may be far from a block opened with the mouse. */
  focusNote(): void {
    const marks = markScroll<Element>([this.view.scrollDOM]);
    this.view.focus();
    restoreScroll(marks);
  }

  dispose(): void { this.stopWaiting?.(); }
}
