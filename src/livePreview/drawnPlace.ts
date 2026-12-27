// Which place in the note something drawn in the editor stands for: the one owner of that question, asked by the
// picture menu, the toolbars, the settings popover, dragging, single pictures and the lightbox's cursor (PAT-253).
// CodeMirror gives a position for anything in the editor, also for what is part of a note, canvas or base
// embedded there: that of the embed. Those pictures are written in another note, so the answer for them is null.
import { EditorView } from "@codemirror/view";
import { readBlockLines } from "../core/block";
import { pictureAtCursor, pictureInBlock, writtenPicture, type PictureRef } from "../core/noteLines";
import { COLLAGE_CALLOUT, EDITOR, isOwn, ownEmbeds } from "../gallery/embeds";
import { docIndex } from "./docLines";

/** A place in the note open in `view`: a position, also as a line (zero-based) and a character on it. */
export interface DrawnPlace { view: EditorView; pos: number; line: number; ch: number }

/** A picture of the note open in `view`. */
export interface DrawnPicture { view: EditorView; at: PictureRef }

/**
 * Where in its note an element drawn in the editor starts: a gallery, a collage's callout or a single picture.
 * Null outside an editor (Reading view), and for what belongs to an embedded note, canvas or base.
 */
export function drawnAt(el: Element): DrawnPlace | null {
  const editor = el.closest<HTMLElement>(EDITOR);
  const view = editor && EditorView.findFromDOM(editor);
  if (!view || !isOwn(editor, el)) return null;
  let pos: number;
  try { pos = view.posAtDOM(el); } catch { return null; /* not in the note's text */ }
  const line = view.state.doc.lineAt(pos);
  return { view, pos, line: line.number - 1, ch: pos - line.from };
}

/** The picture of a gallery or collage whose cell `el` is, or is in; null when that is not a picture of this note. */
export function blockPicture(el: Element, sameLine: boolean): DrawnPicture | null {
  const cell = el.closest(".patchwork-cell, .patchwork-collage-cell");
  // The collage first: its pictures past the ninth are drawn as a gallery inside it.
  const callout = cell?.closest(COLLAGE_CALLOUT);
  const block = callout ?? cell?.closest(".patchwork-gallery");
  if (!cell || !block || !isOwn(block, cell)) return null;
  const place = drawnAt(block);
  if (!place) return null;
  const { view } = place;
  const note = docIndex(view.state.doc);
  const written = readBlockLines(note, place.line, sameLine);
  if (written?.kind !== (callout ? "collage" : "gallery")) return null;
  const { startLine, endLine } = written;
  let at: PictureRef | null;
  if (callout) {
    const embeds = ownEmbeds(callout.querySelector(":scope > .callout-content") ?? callout);
    // After the header line: a picture in the collage's title is not one of its cells.
    at = writtenPicture(note.lines, startLine + 1, endLine, embeds.map((e) => e.getAttribute("src") ?? ""), embeds.findIndex((e) => cell.contains(e)));
  } else {
    // A gallery is drawn from the note's text, with a cell for each picture, its file missing or not.
    at = pictureInBlock(note.lines, startLine, endLine, Array.from(block.querySelectorAll(".patchwork-cell")).indexOf(cell));
  }
  return at && { view, at };
}

/** The picture a single picture's element, as Obsidian draws it in the editor, stands for. */
export function singlePicture(el: Element): DrawnPicture | null {
  const place = drawnAt(el);
  const at = place && pictureAtCursor(docIndex(place.view.state.doc).lines, place.line, place.ch);
  return at && { view: place.view, at };
}
