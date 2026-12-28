// The note as an editor holds it, read once per version of the note and shared by everything that acts on it
// there: Live Preview's galleries, single pictures, dragging and the lightbox's cursor (PAT-168), and in `ui/`
// the picture menu, the commands, the dialogs and the popover (PAT-223). CodeMirror never changes a document
// in place (each change makes a new one), so a version is its own cache key, and an old one is forgotten with it.
import type { Text } from "@codemirror/state";
import type { Editor } from "obsidian";
import { NoteIndex, type NoteGalleries } from "../core/noteIndex";
import { editorView } from "../obsidian";

const indexOf = new WeakMap<Text, NoteIndex>();

/** The note's lines and what they mean, read once per version of it. */
export function docIndex(doc: Text): NoteIndex {
  let index = indexOf.get(doc);
  if (!index) {
    index = new NoteIndex(Array.from(doc.iterLines()));
    indexOf.set(doc, index);
  }
  return index;
}

/** The note in an Obsidian editor; read afresh each time only if Obsidian no longer gives its CodeMirror view. */
export function editorIndex(editor: Editor): NoteIndex {
  const cm = editorView(editor);
  return cm ? docIndex(cm.state.doc) : new NoteIndex(editor.getValue().split("\n"));
}

/** The note's lines. */
export function docLines(doc: Text): readonly string[] {
  return docIndex(doc).lines;
}

/** The note's galleries (with pictures sharing a line counted as one, as `sameLine` says). */
export function docRuns(doc: Text, sameLine: boolean): NoteGalleries {
  return docIndex(doc).galleries(sameLine);
}
