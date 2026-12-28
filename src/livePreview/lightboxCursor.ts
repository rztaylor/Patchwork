// Where the editor's cursor goes when a picture in Live Preview is opened in the lightbox (PAT-191). The
// cursor moves just outside the picture's block, on the side nearer the picture, so typing after the
// viewer closes goes in next to the pictures, and returning focus to the editor has nothing far away to
// scroll to (with the cursor left in, say, a table at the end of the note, the browser scrolled the note
// back there to show the caret).
import { cursorBesideBlock, readBlockLines } from "../core/block";
import { docIndex } from "./docLines";
import { drawnAt } from "./drawnPlace";

/**
 * Move the cursor of the editor drawing `block` (a gallery or collage element) beside that block, on the
 * side nearer `clientY` (the click; null means the top). Returns the editor's text element, for the
 * lightbox to give focus back to on close, or null when `block` is not in an editor or is part of an embedded note.
 */
export function cursorBesidePicture(block: HTMLElement, clientY: number | null, sameLine: boolean): HTMLElement | null {
  const place = drawnAt(block);
  if (!place) return null;
  const { view } = place;
  const doc = view.state.doc;
  const index = docIndex(doc);
  const found = readBlockLines(index, place.line, sameLine);
  if (!found) return null;
  const r = block.getBoundingClientRect();
  const nearTop = clientY === null || clientY < r.top + r.height / 2;
  const at = cursorBesideBlock(index, found.startLine, found.endLine, nearTop, sameLine);
  // No line beside the block (it is the whole note): the cursor stays, focus still returns to the text.
  if (at) view.dispatch({ selection: { anchor: doc.line(at.line + 1).from + at.ch } });
  return view.contentDOM;
}
