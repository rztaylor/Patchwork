// What the editor dialog is editing: a block in the open note (here) or a new collage that is not in
// the note yet (draftSource.ts). The dialog reads and rewrites block text only through this.
import { App, MarkdownView, Notice, TFile } from "obsidian";
import { EditorState } from "@codemirror/state";
import { EditorView, ViewUpdate } from "@codemirror/view";
import { followBlock, readBlockLines } from "../core/block";
import { ensureEmbed } from "../core/collage";
import { nameForNewImage } from "../core/files";
import { headerOverrides, type CollageOverrides } from "../core/overrides";
import { findEmbedSpans, type EmbedSpan } from "../core/params";
import type { PatchworkSettings } from "../core/settings";
import { discardImages, saveNewImage } from "./attachments";

export interface Block {
  kind: "collage" | "gallery";
  text: string;
  templateId: string | null;
  spans: EmbedSpan[];
  /** This collage's own setting overrides, from its header. */
  overrides: CollageOverrides;
}

export interface PanelSource {
  /** The note element the dialog covers, or null to cover the whole window. */
  readonly cover: HTMLElement | null;
  readonly doc: Document;
  /** Width of the note's text, for previewing gallery rows; 0 if it cannot be measured. */
  pageWidth(): number;
  read(): Block | null;
  /** Rewrite the block's text as one undo step. */
  edit(fn: (text: string) => string): void;
  history(kind: "undo" | "redo"): void;
  sourcePath(): string;
  /** The embed to write for a vault image. */
  linkFor(file: TFile): string;
  fileFor(span: EmbedSpan): TFile | null;
  imageSrc(span: EmbedSpan): string | null;
  /**
   * Embeds for images from disk, paste or drop, or null if they could not be taken. `stillOpen`
   * is asked after anything slow, so nothing is written for a dialog that has gone.
   */
  takeFiles(images: File[], stillOpen: () => boolean): Promise<string[] | null>;
  /** Whether the note this belongs to is still the one on screen. */
  stillShown(): boolean;
  dispose(): void;
}

/** The vault file an embed points at, as seen from the note at `sourcePath`. */
export function embedFile(app: App, span: EmbedSpan, sourcePath: string): TFile | null {
  let name = span.embed.target;
  try { name = decodeURI(name); } catch { /* keep as written */ }
  const f = app.metadataCache.getFirstLinkpathDest(name, sourcePath);
  return f instanceof TFile ? f : null;
}

export function fileLink(app: App, file: TFile, sourcePath: string): string {
  return ensureEmbed(app.fileManager.generateMarkdownLink(file, sourcePath));
}

/** A gallery or collage already in a note: every change is applied to the note at once. */
export class NoteSource implements PanelSource {
  readonly cover: HTMLElement | null;
  readonly doc: Document;
  /** The note being edited. The same editor view is reused when its tab opens another note. */
  private file: TFile | null;

  constructor(
    private app: App,
    readonly view: EditorView,
    public pos: number,
    private getSettings: () => PatchworkSettings,
  ) {
    this.doc = view.dom.ownerDocument;
    this.cover = view.dom.closest<HTMLElement>(".workspace-leaf-content");
    this.file = this.noteFile();
  }

  private noteView(): MarkdownView | null {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const v = leaf.view as MarkdownView;
      if (v.containerEl.contains(this.view.dom)) return v;
    }
    return null;
  }

  private noteFile(): TFile | null { return this.noteView()?.file ?? null; }

  /** Whether our editor still shows the same note (writing is only safe then). */
  sameNote(): boolean { return this.noteFile() === this.file; }

  stillShown(): boolean {
    return this.view.dom.isConnected && this.view.dom.offsetParent !== null && this.sameNote();
  }

  /** Keep our position pinned to the block as text above it changes. */
  onUpdate(u: ViewUpdate): void {
    this.pos = followBlock(u.startState.doc.toString(), this.pos, u.state.doc.toString(), u.changes.mapPos(this.pos, -1), this.getSettings().sameLine);
  }

  private locate(state: EditorState = this.view.state): (Block & { from: number; to: number }) | null {
    const doc = state.doc;
    const line = doc.lineAt(Math.min(this.pos, doc.length));
    const lines = doc.toString().split("\n");
    const r = readBlockLines(lines, line.number - 1, this.getSettings().sameLine);
    if (!r) return null;
    const from = doc.line(r.startLine + 1).from;
    const to = doc.line(r.endLine + 1).to;
    const text = doc.sliceString(from, to);
    return { kind: r.kind, from, to, text, templateId: r.templateId, spans: findEmbedSpans(text), overrides: r.kind === "collage" ? headerOverrides(text.split("\n")[0]) : {} };
  }

  read(): Block | null { return this.locate(); }

  pageWidth(): number { return Math.floor(this.view.contentDOM.clientWidth); }

  edit(fn: (text: string) => string): void {
    const b = this.locate();
    if (!b) return;
    const next = fn(b.text);
    if (next === b.text) return;
    this.view.dispatch({ changes: { from: b.from, to: b.to, insert: next }, userEvent: "input.patchwork" });
  }

  /** Text of the line above / below the block, or undefined at the start / end of the note. */
  neighbours(): { prev?: string; next?: string } {
    const b = this.locate();
    if (!b) return {};
    const doc = this.view.state.doc;
    const first = doc.lineAt(b.from).number;
    const last = doc.lineAt(b.to).number;
    return {
      prev: first > 1 ? doc.line(first - 1).text : undefined,
      next: last < doc.lines ? doc.line(last + 1).text : undefined,
    };
  }

  history(kind: "undo" | "redo"): void {
    const v = this.noteView();
    if (v) kind === "undo" ? v.editor.undo() : v.editor.redo();
  }

  sourcePath(): string { return this.noteFile()?.path ?? ""; }
  linkFor(file: TFile): string { return fileLink(this.app, file, this.sourcePath()); }
  fileFor(span: EmbedSpan): TFile | null { return embedFile(this.app, span, this.sourcePath()); }

  imageSrc(span: EmbedSpan): string | null {
    const file = this.fileFor(span);
    return file ? this.app.vault.getResourcePath(file) : null;
  }

  /** Save the images into the vault at once. */
  async takeFiles(images: File[], stillOpen: () => boolean): Promise<string[] | null> {
    const sourcePath = this.sourcePath();
    const now = new Date();
    const created: TFile[] = [];
    try {
      for (const f of images) created.push(await saveNewImage(this.app, nameForNewImage(f, now), f, sourcePath));
    } catch (err) {
      await discardImages(this.app, created);
      new Notice(`Could not save an image: ${(err as Error).message}`);
      return null;
    }
    // Saving takes a moment: never edit if the editor was closed or the note changed meanwhile.
    if (!stillOpen()) {
      await discardImages(this.app, created);
      new Notice("The image was not added: its note was closed.");
      return null;
    }
    return created.map((f) => this.linkFor(f));
  }

  dispose(): void {}
}
