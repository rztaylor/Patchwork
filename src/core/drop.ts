// Pure: dragging a picture to another place in the note (PAT-150, PAT-151), onto a single picture to make a
// gallery of the two (PAT-184), or onto a collage (PAT-156):
// where it may land, and the note after it lands. No DOM, no Obsidian imports.
import { readBlockLines } from "./block.ts";
import { embedForGallery } from "./embedEdit.ts";
import { editorBodyStart } from "./frontmatter.ts";
import { blank, cutPicture, type Galleries, indexInBlock, keepDivider, liftLine, movable, movableSpan, moveLine, pictureInBlock, type PictureRef, replaceLines, runAt, same, setDown, setsDownAs } from "./noteLines.ts";
import { type Note, type NoteIndex, readNote } from "./noteIndex.ts";
import { findEmbedSpans, parseImageLine } from "./embed.ts";
import type { ImageRun } from "./galleryRuns.ts";
import { standsAlone } from "./params.ts";

/** Where a dragged picture can land: before a line of the note, in a gap of a gallery, or beside a single picture. */
export type DropTarget =
  | { kind: "line"; line: number }
  /** `line` is the gallery's first line; `gap` is the number of its pictures before the gap (0 to all). */
  | { kind: "gap"; line: number; gap: number }
  /** On a single picture (PAT-184): `line` is its line; the two become a gallery, the dropped one `after` it or before. */
  | { kind: "picture"; line: number; after: boolean };

export type DragSource = { kind: "single" } | { kind: "gallery"; run: ImageRun };

/** What is dragged: a single picture Move up/down can move, or a picture of a gallery. Null otherwise. */
export function dragSource(note: Note, at: PictureRef, g: Galleries): DragSource | null {
  const index = readNote(note);
  const { lines } = index;
  if (at.line < index.bodyStart || at.line >= lines.length) return null;
  if (at.index < 0 || at.index >= findEmbedSpans(lines[at.line]).length) return null;
  const run = runAt(index, at.line, g);
  if (run) return { kind: "gallery", run };
  return movable(index, at, g) ? { kind: "single" } : null;
}

/** Whether the picture can be dragged to another place: a single picture, as Move up/down, or a gallery picture. */
export function canDragPicture(note: Note, at: PictureRef, g: Galleries): boolean {
  return dragSource(note, at, g) !== null;
}

/**
 * The lines of those single pictures (as `findFloatablePictures` gives them) that can be dragged: the same
 * answer as `canDragPicture` for each, without searching their lines again.
 */
export function draggableLines(note: Note, pictures: readonly { line: number; from: number; to: number }[], g: Galleries): ReadonlySet<number> {
  const index = readNote(note);
  return new Set(pictures.filter((p) => movableSpan(index, p, g)).map((p) => p.line));
}

/** A single picture a dragged picture may be dropped on: one that can be dragged on its own and does not stand alone. */
function singleTarget(index: NoteIndex, line: number, g: Galleries): boolean {
  const own = parseImageLine(index.lines[line], true);
  if (own?.length !== 1 || standsAlone(own[0].params)) return false;
  return dragSource(index, { line, index: 0 }, g)?.kind === "single";
}

/** Every place to try: before each block and heading, after the last block, each gap of each gallery but the dragged picture's own place, and each single picture. */
function candidates(index: NoteIndex, at: PictureRef, g: Galleries, src: DragSource): DropTarget[] {
  const starts = new Set<number>();
  const { lines, chunks: all } = index;
  for (const c of all) starts.add(c.start);
  index.editorKinds.forEach((kind, i) => { if (kind === "heading") starts.add(i); });
  // The end: just after the last block, so blank lines at the very end stay there.
  if (all.length) starts.add(all[all.length - 1].end + 1);
  const out: DropTarget[] = [...starts].sort((a, b) => a - b).map((line) => ({ kind: "line", line }));
  // A picture that stands alone (floated, centred, pw:solo) joins as an ordinary one, losing what kept it apart (PAT-184).
  if (g) {
    // Just before and just after the dragged picture in its own gallery is where it is already (PAT-214).
    const own = src.kind === "gallery" ? { line: src.run.startLine, index: indexInBlock(lines, src.run.startLine, at) } : null;
    const stays = (line: number, gap: number) => own?.line === line && (gap === own.index || gap === own.index + 1);
    for (const run of index.galleries(g.sameLine).runs) {
      for (let gap = 0; gap <= run.embeds.length; gap++) if (!stays(run.startLine, gap)) out.push({ kind: "gap", line: run.startLine, gap });
    }
    for (let i = index.bodyStart; i < lines.length; i++) {
      if (i !== at.line && singleTarget(index, i, g)) out.push({ kind: "picture", line: i, after: false }, { kind: "picture", line: i, after: true });
    }
  }
  return out;
}

/** The note after dropping the picture at `target`, with the line it is on; null when nothing changes. */
export function drop(note: Note, at: PictureRef, g: Galleries, src: DragSource, target: DropTarget): { lines: string[]; line: number } | null {
  const index = readNote(note);
  const { lines } = index;
  const text = lines[at.line];
  const span = findEmbedSpans(text)[at.index];
  let embed = text.slice(span.from, span.to);
  let out: { lines: string[]; line: number };
  if (target.kind === "line") {
    if (src.kind === "single") return moveLine(lines, at, g, target.line);
    const { rest, map } = cutPicture(lines, at, src.run);
    out = setDown(rest, target.line > at.line ? map(target.line) : target.line, embed);
    return same(out.lines, lines) ? null : out;
  }
  // Joining a gallery: what kept the picture apart (float, centre, solo) goes (PAT-184).
  embed = embedForGallery(embed);
  const added = [...lines];
  let from = at;
  let line: number;
  /** Put a line into `added` before line `i`, keeping `from` on the dragged picture. */
  const insert = (i: number, value: string) => {
    added.splice(i, 0, value);
    if (from.line >= i) from = { line: from.line + 1, index: from.index };
  };
  if (target.kind === "picture") {
    if (target.line < 0 || target.line >= lines.length || target.line === at.line || !g) return null;
    line = target.after ? target.line + 1 : target.line;
    insert(line, embed);
    // The two pictures make a paragraph of their own: a blank line keeps text above or below out of it.
    const first = target.after ? line - 1 : line;
    if (first + 2 < added.length && !blank(added[first + 2])) insert(first + 2, "");
    if (first > editorBodyStart(added) && !blank(added[first - 1])) { insert(first, ""); line++; }
  } else {
    const run = runAt(index, target.line, g);
    if (run?.startLine !== target.line || target.gap < 0 || target.gap > run.embeds.length) return null;
    // Put the picture in first, then take it out of where it was, found again in the changed note.
    const before = target.gap < run.embeds.length ? pictureInBlock(lines, run.startLine, run.endLine, target.gap) : null;
    const after = target.gap > 0 ? pictureInBlock(lines, run.startLine, run.endLine, target.gap - 1) : null;
    if (after && before && after.line === before.line) {
      // Between two pictures sharing a line: on that line, between them.
      const end = findEmbedSpans(added[after.line])[after.index].to;
      added[after.line] = `${added[after.line].slice(0, end)} ${embed}${added[after.line].slice(end)}`;
      line = after.line;
      if (at.line === after.line && at.index > after.index) from = { line: at.line, index: at.index + 1 };
    } else {
      // Otherwise on a line of its own, after the line of the picture before it (or before the first).
      line = after ? after.line + 1 : before!.line;
      insert(line, embed);
    }
  }
  if (src.kind === "single") {
    const { rest, map } = liftLine(added, from, g);
    out = keepDivider(lines, { lines: rest, line: line > from.line ? map(line) : line });
  } else {
    // Within its own gallery it is in that gallery still, and only its line is cut: no need to read the changed note.
    const own = target.line === src.run.startLine ? { startLine: from.line, endLine: from.line } : runAt(added, from.line, g);
    if (!own) return null;
    const { rest, map } = cutPicture(added, from, own);
    out = { lines: rest, line: line > from.line ? map(line) : line };
  }
  return same(out.lines, lines) ? null : out;
}

/**
 * The places the dragged picture can be dropped, leaving out any where the drop would change nothing
 * (just above or below a single picture, or either side of a gallery picture in its own gallery):
 * - before a line: between two blocks (paragraphs, galleries, pictures, lists, quotes, whole code
 *   blocks), before a heading, or after the last block. The picture lands on its own line with a blank
 *   line on each side.
 * - in a gap of a gallery: it joins the gallery there as one more embed.
 * - on a single picture, before or after it (PAT-184): the two become a gallery, set apart from text
 *   by blank lines. Not on a picture that stands alone (floated, centred or pw:solo), nor with galleries off.
 * A dragged picture that stands alone joins a gallery as an ordinary picture: its float, centring or
 * pw:solo is removed (embedForGallery). Set down between blocks, it keeps them.
 * Empty when the picture cannot be dragged (a collage, list, quote or code picture, or one sharing its
 * line with text).
 */
export function dropTargets(note: Note, at: PictureRef, g: Galleries): DropTarget[] {
  const index = readNote(note);
  const { lines } = index;
  const src = dragSource(index, at, g);
  if (!src) return [];
  // Worked out without trying every drop in full (PAT-168): taking the picture out is the same for every
  // line target, so it is done once; and joining another gallery or a single picture always changes the
  // note, as that gallery gains a picture or the two become one. Only gaps of the picture's own gallery are tried as a drop.
  const lifted = src.kind === "single" ? liftLine(lines, at, g) : cutPicture(lines, at, src.run);
  const span = findEmbedSpans(lines[at.line])[at.index];
  const text = src.kind === "single" ? lines[at.line] : lines[at.line].slice(span.from, span.to);
  const stays = setsDownAs(lines, lifted.rest, text);
  return candidates(index, at, g, src).filter((t) => {
    if (t.kind === "line") return !stays(t.line > at.line ? lifted.map(t.line) : t.line);
    if (src.kind === "gallery" && t.kind === "gap" && t.line === src.run.startLine) return drop(index, at, g, src, t) !== null;
    return true;
  });
}

/**
 * Drop the dragged picture at `target` (one of `dropTargets`), with the line it is on afterwards.
 * Only that picture's embed moves. Null when it cannot be dragged there or nothing would change.
 */
export function dropPicture(note: Note, at: PictureRef, g: Galleries, target: DropTarget): { lines: string[]; line: number } | null {
  const index = readNote(note);
  const src = dragSource(index, at, g);
  if (!src) return null;
  const known = candidates(index, at, g, src).some((t) => t.kind === target.kind && t.line === target.line
    && (t.kind === "line" || (t.kind === "gap" && target.kind === "gap" && t.gap === target.gap) || (t.kind === "picture" && target.kind === "picture" && t.after === target.after)));
  return known ? drop(index, at, g, src, target) : null;
}

/** A collage a dragged picture can be dropped onto (PAT-156): its first (header) and last line. */
export interface CollageTarget { startLine: number; endLine: number }

/**
 * The collages the dragged picture can be dropped onto: every collage in the note's body that has a
 * layout for one more picture (fewer than `maxCount`). Empty when the picture cannot be dragged.
 */
export function collageDropTargets(note: Note, at: PictureRef, g: Galleries, maxCount: number): CollageTarget[] {
  const index = readNote(note);
  const { lines } = index;
  if (!dragSource(index, at, g)) return [];
  const out: CollageTarget[] = [];
  for (let i = 0; i < lines.length; i++) {
    const c = index.collageAt(i);
    if (!c) continue;
    if (findEmbedSpans(lines.slice(c.start, c.end + 1).join("\n")).length < maxCount) out.push({ startLine: c.start, endLine: c.end });
    i = c.end;
  }
  return out;
}

/**
 * The note after moving the dragged picture onto a collage, as the editor's draft of that collage says
 * (PAT-156): the collage's lines become `collageText`, and the picture leaves its old place, cut out as a
 * drag cuts it. The picture leaves only if `collageText` holds one more copy of `embed` than the collage did
 * (the user may have removed it from the draft); the collage is written either way. Null if the picture or the collage is no longer
 * where they were, or nothing would change.
 */
export function moveIntoCollage(note: Note, at: PictureRef, g: Galleries, collage: CollageTarget, collageText: string, embed: string): string[] | null {
  const index = readNote(note);
  const { lines } = index;
  const src = dragSource(index, at, g);
  const b = readBlockLines(index, collage.startLine, g?.sameLine ?? false);
  if (!src || b?.kind !== "collage" || b.startLine !== collage.startLine || b.endLine !== collage.endLine) return null;
  if (at.line >= collage.startLine && at.line <= collage.endLine) return null;
  // The picture moves only if the draft holds more copies of its embed than the collage had: a collage that
  // already showed the same picture, with the dropped copy removed in the draft, leaves it where it was (PAT-161).
  const copies = (text: string) => findEmbedSpans(text).filter((s) => s.text === embed).length;
  const moves = copies(collageText) > copies(lines.slice(collage.startLine, collage.endLine + 1).join("\n"));
  const lift = (from: readonly string[]) => (src.kind === "single" ? liftLine(from, at, g).rest : cutPicture(from, at, src.run).rest);
  const write = (from: readonly string[]) => replaceLines(from, collage.startLine, collage.endLine, collageText.split("\n"));
  // The later of the two is changed first, so the earlier one's lines stay where they were.
  const moved = !moves ? write(lines) : at.line > collage.endLine ? write(lift(lines)) : lift(write(lines));
  const out = keepDivider(lines, { lines: moved, line: 0 }).lines;
  return same(out, lines) ? null : out;
}
