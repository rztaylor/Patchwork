// Read and write a collage's own setting overrides, which live in its callout header in the note.
// Every write is one editor transaction, so it is one undo step.
import type { EditorView } from "@codemirror/view";
import { readBlockLines } from "../core/block";
import {
  clearCollageOverrides, headerOverrides, setCollageChoice, setCollageOverride,
  type ChoiceKey, type ChoiceValue, type CollageOverrides, type OverrideKey,
} from "../core/overrides";

function headerLine(view: EditorView, pos: number): { from: number; to: number; text: string } | null {
  const doc = view.state.doc;
  const line = doc.lineAt(Math.min(pos, doc.length));
  const r = readBlockLines(doc.toString().split("\n"), line.number - 1);
  if (!r || r.kind !== "collage") return null;
  const h = doc.line(r.startLine + 1);
  return { from: h.from, to: h.to, text: h.text };
}

export function readOverrides(view: EditorView, pos: number): CollageOverrides {
  const h = headerLine(view, pos);
  return h ? headerOverrides(h.text) : {};
}

function rewrite(view: EditorView, pos: number, fn: (header: string) => string): void {
  const h = headerLine(view, pos);
  if (!h) return;
  const next = fn(h.text);
  if (next !== h.text) view.dispatch({ changes: { from: h.from, to: h.to, insert: next }, userEvent: "input.patchwork" });
}

/** Set (or, with null, clear) one override on this collage. */
export function writeOverride(view: EditorView, pos: number, key: OverrideKey, value: number | null): void {
  rewrite(view, pos, (h) => setCollageOverride(h, key, value));
}

/** Set (or, with null, clear) this collage's frame or frame colour. */
export function writeChoice<K extends ChoiceKey>(view: EditorView, pos: number, key: K, value: ChoiceValue<K> | null): void {
  rewrite(view, pos, (h) => setCollageChoice(h, key, value));
}

/** Return this collage to the plugin defaults. */
export function clearOverrides(view: EditorView, pos: number): void {
  rewrite(view, pos, clearCollageOverrides);
}
