// The note as Live Preview reads it, once per version of the note, shared by the gallery widget, single
// pictures, dragging and the lightbox's cursor (PAT-168). CodeMirror never changes a document in place (each
// change makes a new one), so a version is its own cache key, and an old one is forgotten with it.
import type { Text } from "@codemirror/state";
import { NoteIndex, type NoteGalleries } from "../core/noteIndex";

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

/** The note's lines. */
export function docLines(doc: Text): readonly string[] {
  return docIndex(doc).lines;
}

/** The note's galleries (with pictures sharing a line counted as one, as `sameLine` says). */
export function docRuns(doc: Text, sameLine: boolean): NoteGalleries {
  return docIndex(doc).galleries(sameLine);
}
