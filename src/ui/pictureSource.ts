// What the Picture dialog edits: one picture's embed in the open note. It follows the picture as the note
// changes, never whatever comes to stand where it was, and rewrites only the embed's own text, so each change is
// one undo step in the note. Saving
// new images, the note's history and whether the note is still shown are a NoteSource's, reused here.
import type { App } from "obsidian";
import type { EditorState } from "@codemirror/state";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import { findEmbedSpans, type EmbedSpan } from "../core/embed";
import { followPicture } from "../core/followPictures";
import type { PatchworkSettings } from "../core/settings";
import { OWN_EDIT } from "../core/textChange";
import { NoteSource } from "./panelSource";

export interface LocatedPicture { from: number; to: number; span: EmbedSpan }

export class PictureSource {
  private note: NoteSource;
  /** Whether the note is changing because of `edit`, which knows where the picture is. */
  private writing = false;

  constructor(app: App, readonly view: EditorView, /** Where the embed starts; null once it cannot be told. */ private pos: number | null, getSettings: () => PatchworkSettings) {
    this.note = new NoteSource(app, view, pos, getSettings);
  }

  get page(): HTMLElement { return this.note.page; }
  get cover(): HTMLElement | null { return this.note.cover; }

  /** The embed that starts at our position, or the one around it. */
  read(): LocatedPicture | null { return this.locate(this.view.state); }

  private locate({ doc }: EditorState): LocatedPicture | null {
    if (this.pos === null || this.pos > doc.length) return null;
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
    this.pos = at.from;
    this.writing = true;
    try {
      this.view.dispatch({ changes: { from: at.from, to: at.to, insert: next }, userEvent: OWN_EDIT });
    } finally {
      this.writing = false;
    }
  }

  /** Keep to our picture as the note changes. False once it cannot be told for certain which one it is (followPicture). */
  onUpdate(u: ViewUpdate): boolean {
    if (!u.docChanged || this.writing) return this.pos !== null;
    const was = this.locate(u.startState);
    const undone = u.transactions.some((t) => t.isUserEvent("undo") || t.isUserEvent("redo"));
    this.pos = was && (followPicture(u.startState.doc.toString(), was, u.state.doc.toString(), undone)?.from ?? null);
    return this.pos !== null;
  }

  history(kind: "undo" | "redo"): void { this.note.history(kind); }
  sameNote(): boolean { return this.note.sameNote(); }
  stillShown(): boolean { return this.note.stillShown(); }
  beforeLeaving(fn: () => void): void { this.note.beforeLeaving(fn); }
  changedElsewhere(): boolean { return this.note.changedElsewhere(); }
  focusNote(): void { this.note.focusNote(); }
  dispose(): void { this.note.dispose(); }
  imageSrc(span: EmbedSpan): string | null { return this.note.imageSrc(span); }
  takeFiles(images: File[], cancel: () => string | null): Promise<string[] | null> { return this.note.takeFiles(images, cancel); }
}
