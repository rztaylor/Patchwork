// The note's lines and gallery runs in Live Preview, read once per version of the note and shared by the
// gallery widget, floated pictures and dragging (PAT-168). CodeMirror never changes a document in place
// (each change makes a new one), so a version is its own cache key, and an old one is forgotten with it.
import type { Text } from "@codemirror/state";
import { findImageRuns, type ImageRun } from "../core/params";

const linesOf = new WeakMap<Text, readonly string[]>();
const runsOf = new WeakMap<Text, Map<boolean, DocRuns>>();

/** The galleries of one version of the note, and the lines of plain stacked pictures. */
export interface DocRuns { runs: readonly ImageRun[]; stacked: readonly number[] }

/** The note's lines, split once per version of it. */
export function docLines(doc: Text): readonly string[] {
  let lines = linesOf.get(doc);
  if (!lines) {
    const out: string[] = [];
    for (const line of doc.iterLines()) out.push(line);
    lines = out;
    linesOf.set(doc, lines);
  }
  return lines;
}

/** The note's galleries (with pictures sharing a line counted as one, as `sameLine` says), found once per version. */
export function docRuns(doc: Text, sameLine: boolean): DocRuns {
  let byMode = runsOf.get(doc);
  if (!byMode) runsOf.set(doc, (byMode = new Map<boolean, DocRuns>()));
  let found = byMode.get(sameLine);
  if (!found) {
    const stacked: number[] = [];
    found = { runs: findImageRuns(docLines(doc), sameLine, stacked), stacked };
    byMode.set(sameLine, found);
  }
  return found;
}
