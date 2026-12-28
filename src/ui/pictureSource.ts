// What the Picture dialog edits: one picture's embed in the open note. It follows the embed as the note
// changes and rewrites only the embed's own text, so each change is one undo step in the note. Saving
// new images, the note's history and whether the note is still shown are a NoteSource's, reused here.
import type { App, TFile } from "obsidian";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import { findEmbedSpans, type EmbedSpan } from "../core/embed";
import type { PatchworkSettings } from "../core/settings";
import { OWN_EDIT } from "../core/textChange";
import { NoteSource } from "./panelSource";

export interface LocatedPicture { from: number; to: number; span: EmbedSpan }

export class PictureSource {
  private note: NoteSource;

  constructor(app: App, readonly view: EditorView, private pos: number, getSettings: () => PatchworkSettings) {
    this.note = new NoteSource(app, view, pos, getSettings);
  }

  get page(): HTMLElement { return this.note.page; }
  get cover(): HTMLElement | null { return this.note.cover; }

  /** The embed that starts at our position, or the one around it. */
  read(): LocatedPicture | null {
    const doc = this.view.state.doc;
    if (this.pos > doc.length) return null;
    const line = doc.lineAt(this.pos);
    const ch = this.pos - line.from;
    const spans = findEmbedSpans(line.text);
    const span = spans.find((s) => s.from === ch) ?? spans.find((s) => ch > s.from && ch < s.to);
    return span ? { from: line.from + span.from, to: line.from + span.to, span } : null;
  }

  /** Rewrite the embed's text as one undo step. */
  edit(fn: (embed: string) => string): void {
    const at = this.read();
    if (!at) return;
    const next = fn(at.span.text);
    if (next === at.span.text) return;
    this.view.dispatch({ changes: { from: at.from, to: at.to, insert: next }, userEvent: OWN_EDIT });
    this.pos = at.from;
  }

  /** Keep our position at the embed's start as the note changes (a rewrite of the embed starts there too). */
  onUpdate(u: ViewUpdate): void {
    if (u.docChanged) this.pos = u.changes.mapPos(this.pos, -1);
  }

  history(kind: "undo" | "redo"): void { this.note.history(kind); }
  sameNote(): boolean { return this.note.sameNote(); }
  stillShown(): boolean { return this.note.stillShown(); }
  beforeLeaving(fn: () => void): void { this.note.beforeLeaving(fn); }
  changedElsewhere(): boolean { return this.note.changedElsewhere(); }
  dispose(): void { this.note.dispose(); }
  fileFor(span: EmbedSpan): TFile | null { return this.note.fileFor(span); }
  imageSrc(span: EmbedSpan): string | null { return this.note.imageSrc(span); }
  takeFiles(images: File[], cancel: () => string | null): Promise<string[] | null> { return this.note.takeFiles(images, cancel); }
}
