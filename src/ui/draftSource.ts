// A new collage or gallery in the editor dialog. The note and the vault are untouched until insert(): changes
// go to a draft with its own undo history, and images from outside the vault are held in memory.
import { App, Editor, MarkdownView, Notice, TFile } from "obsidian";
import { buildCollageBlock, padBlock } from "../core/collage";
import { buildGalleryBlock, draftKind, EMPTY_GALLERY, newHistory, pendingTarget, record, redo, resolvePending, undo, usedSources, type History, type Placed } from "../core/draft";
import { nameForNewImage } from "../core/files";
import { headerOverrides } from "../core/overrides";
import { parseCollageHeader } from "../core/header";
import { findEmbedSpans, type EmbedSpan } from "../core/params";
import { placeCollage, safeInsertPosition, selectedEmbeds, widenToCollages } from "../core/selection";
import { discardImages, saveNewImage } from "./attachments";
import { fileLink, type Block, type PanelSource } from "./panelSource";
import { resolveImage } from "../obsidian";

interface Pending { file: File; name: string; url: string }

export class DraftSource implements PanelSource {
  // The whole window, so the note cannot be left or changed by a stray click.
  readonly cover = null;
  readonly doc: Document;
  private file: TFile | null;
  private draft: History;
  /** Images waiting to be saved, by the stand-in link target in the draft. */
  private pending = new Map<string, Pending>();
  private count = 0;
  /** The image embeds selected when the dialog opened, in order. */
  private sources: Placed[] = [];
  private selection = "";

  constructor(private app: App, private editor: Editor, private view: MarkdownView, kind: Block["kind"]) {
    this.doc = view.containerEl.ownerDocument;
    this.file = view.file;
    const embeds: string[] = [];
    if (editor.getSelection().trim()) {
      const { from, to } = this.selectionRange();
      this.selection = editor.getRange(from, to);
      for (const e of selectedEmbeds(this.selection)) {
        const span = findEmbedSpans(e.text)[0];
        const file = span ? resolveImage(app, span.embed.target, this.sourcePath()) : null;
        // An image that cannot be found stays where it is: its key matches nothing in the draft.
        this.sources.push({ key: file?.path ?? "", text: e.text });
        if (file) embeds.push(e.text);
      }
    }
    this.draft = newHistory(kind === "collage" ? buildCollageBlock(null, embeds) : embeds.length ? buildGalleryBlock(embeds) : EMPTY_GALLERY);
  }

  /** The selected range, widened to whole collages where it touches one. */
  private selectionRange() {
    const from = this.editor.getCursor("from");
    const to = this.editor.getCursor("to");
    if (!this.editor.getSelection()) return { from, to };
    const wide = widenToCollages(this.editor.getValue().split("\n"), from.line, to.line);
    return {
      from: wide.from < from.line || /^\s*>/.test(this.editor.getLine(from.line)) ? { line: wide.from, ch: 0 } : from,
      to: wide.to > to.line || /^\s*>/.test(this.editor.getLine(to.line)) ? { line: wide.to, ch: this.editor.getLine(wide.to).length } : to,
    };
  }

  pageWidth(): number { return Math.floor(this.view.contentEl.querySelector(".cm-content")?.clientWidth ?? 0); }

  read(): Block {
    const text = this.draft.present;
    const kind = draftKind(text);
    const header = kind === "collage" ? text.split("\n")[0] : "";
    return {
      kind,
      text,
      templateId: parseCollageHeader(header)?.templateId ?? null,
      spans: findEmbedSpans(text),
      overrides: headerOverrides(header),
    };
  }

  edit(fn: (text: string) => string): void { this.draft = record(this.draft, fn(this.draft.present)); }

  history(kind: "undo" | "redo"): void { this.draft = kind === "undo" ? undo(this.draft) : redo(this.draft); }

  sourcePath(): string { return this.file?.path ?? ""; }

  /** An image that was selected in the note keeps its text (caption, settings) when picked again. */
  linkFor(file: TFile): string {
    return this.sources.find((s) => s.key === file.path)?.text ?? fileLink(this.app, file, this.sourcePath());
  }

  fileFor(span: EmbedSpan): TFile | null {
    return this.pending.has(span.embed.target) ? null : resolveImage(this.app, span.embed.target, this.sourcePath());
  }

  imageSrc(span: EmbedSpan): string | null {
    const waiting = this.pending.get(span.embed.target);
    if (waiting) return waiting.url;
    const file = this.fileFor(span);
    return file ? this.app.vault.getResourcePath(file) : null;
  }

  /** Hold the images in memory; they are saved only on insert. */
  async takeFiles(images: File[]): Promise<string[]> {
    const now = new Date();
    return images.map((file) => {
      const name = nameForNewImage(file, now);
      const target = pendingTarget(++this.count, name);
      this.pending.set(target, { file, name, url: URL.createObjectURL(file) });
      return `![[${target}]]`;
    });
  }

  stillShown(): boolean {
    const el = this.view.containerEl;
    return el.isConnected && el.offsetParent !== null && this.view.file === this.file;
  }

  /**
   * Save the waiting images and write the block into the note, as one editor change. Returns false,
   * leaving the note and the vault as they were, if that could not be done.
   */
  async insert(stillOpen: () => boolean): Promise<boolean> {
    const sourcePath = this.sourcePath();
    const { kind, text, spans } = this.read();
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
      return false;
    }
    if (!stillOpen()) {
      await discardImages(this.app, created);
      new Notice(`The ${kind} was not inserted: its note was closed.`);
      return false;
    }
    const block = resolvePending(text, links);
    this.write(kind === "gallery" ? buildGalleryBlock(findEmbedSpans(block).map((e) => e.text)) : block, spans);
    return true;
  }

  private write(block: string, spans: EmbedSpan[]): void {
    const editor = this.editor;
    let { from, to } = this.selectionRange();
    // The selected images that are in the new block move into it. If the selection is no longer what it
    // was (the note changed under us), none do and nothing is taken out of the note.
    const unchanged = !!editor.getSelection() && editor.getRange(from, to) === this.selection;
    const used = unchanged
      ? usedSources(this.sources, spans.map((s) => ({ key: this.fileFor(s)?.path ?? s.embed.target, text: s.text })))
      : new Set<number>();
    // With none of the selected images used, leave the selection alone and add the block below it. A
    // bare insert must also not cut a collage, link, code block or frontmatter in two.
    if (!used.size) {
      const at = editor.getSelection() ? { line: to.line, ch: editor.getLine(to.line).length } : from;
      from = to = safeInsertPosition(editor.getValue().split("\n"), at);
    }
    const selection = editor.getRange(from, to);
    const before = editor.getLine(from.line).slice(0, from.ch);
    const after = editor.getLine(to.line).slice(to.ch);
    const prev = from.line > 0 ? editor.getLine(from.line - 1) : undefined;
    const next = to.line < editor.lastLine() ? editor.getLine(to.line + 1) : undefined;
    const text = selection ? placeCollage(selection, block, used) : block;
    editor.replaceRange(padBlock(text, before, after, prev, next), from, to);
  }

  focusNote(): void { this.editor.focus(); }

  dispose(): void { this.pending.forEach((p) => URL.revokeObjectURL(p.url)); }
}
