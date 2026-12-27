// Read and write a collage's own setting overrides, which live in its callout header in the note.
// Every write is one editor transaction, so it is one undo step.
import type { EditorView } from "@codemirror/view";
import { blockAt } from "../core/block";
import { OWN_EDIT } from "../core/textChange";
import {
  clearCollageOverrides, setCollageChoice, setCollageOverride,
  type ChoiceKey, type ChoiceValue, type CollageOverrides, type OverrideKey,
} from "../core/overrides";
import { docIndex } from "../livePreview/docLines";

/** The collage at `pos` and its header line; null if `pos` is not in a collage, or is null (an Undo took it away). */
function collageAt(view: EditorView, pos: number | null) {
  if (pos === null) return null;
  const doc = view.state.doc;
  const line = doc.lineAt(Math.min(pos, doc.length));
  const b = blockAt(docIndex(doc), line.number - 1);
  if (!b || b.kind !== "collage") return null;
  const h = doc.line(b.startLine + 1);
  return { block: b, header: { from: h.from, to: h.to, text: h.text } };
}

export function readOverrides(view: EditorView, pos: number | null): CollageOverrides {
  return collageAt(view, pos)?.block.overrides ?? {};
}

function rewrite(view: EditorView, pos: number | null, fn: (header: string) => string): void {
  const h = collageAt(view, pos)?.header;
  if (!h) return;
  const next = fn(h.text);
  if (next !== h.text) view.dispatch({ changes: { from: h.from, to: h.to, insert: next }, userEvent: OWN_EDIT });
}

/** Set (or, with null, clear) one override on this collage. */
export function writeOverride(view: EditorView, pos: number | null, key: OverrideKey, value: number | null): void {
  rewrite(view, pos, (h) => setCollageOverride(h, key, value));
}

/** Set (or, with null, clear) this collage's frame or frame colour. */
export function writeChoice<K extends ChoiceKey>(view: EditorView, pos: number | null, key: K, value: ChoiceValue<K> | null): void {
  rewrite(view, pos, (h) => setCollageChoice(h, key, value));
}

/** Return this collage to the plugin defaults. */
export function clearOverrides(view: EditorView, pos: number | null): void {
  rewrite(view, pos, clearCollageOverrides);
}
