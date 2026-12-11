// Pure: dragging a picture to another place in the note (PAT-150, PAT-151) or onto a collage (PAT-156):
// where it may land, and the note after it lands. No DOM, no Obsidian imports.
import { collageAt, readBlockLines } from "./block.ts";
import { editorBodyStart } from "./frontmatter.ts";
import { chunks, cutPicture, type Galleries, liftLine, movable, moveLine, pictureInBlock, type PictureRef, replaceLines, runAt, same, setDown } from "./noteLines.ts";
import { codeLines, fenceTracker, findEmbedSpans, findImageRuns, type ImageRun, parseImageLine, standsAlone } from "./params.ts";

/** Where a dragged picture can land: before a line of the note, or in a gap of a gallery. */
export type DropTarget =
  | { kind: "line"; line: number }
  /** `line` is the gallery's first line; `gap` is the number of its pictures before the gap (0 to all). */
  | { kind: "gap"; line: number; gap: number };

export type DragSource = { kind: "single" } | { kind: "gallery"; run: ImageRun };

/** What is dragged: a single picture Move up/down can move, or a picture of a gallery. Null otherwise. */
export function dragSource(lines: readonly string[], at: PictureRef, g: Galleries): DragSource | null {
  if (at.line < editorBodyStart(lines) || at.line >= lines.length) return null;
  if (at.index < 0 || at.index >= findEmbedSpans(lines[at.line]).length) return null;
  const run = runAt([...lines], at.line, g);
  if (run) return { kind: "gallery", run };
  return movable(lines, at, g) && chunks(lines).some((c) => c.start <= at.line && at.line <= c.end) ? { kind: "single" } : null;
}

/** Whether the picture can be dragged to another place: a single picture, as Move up/down, or a gallery picture. */
export function canDragPicture(lines: readonly string[], at: PictureRef, g: Galleries): boolean {
  return dragSource(lines, at, g) !== null;
}

/** Every place to try: before each block and heading, after the last block, and each gap of each gallery. */
export function candidates(lines: readonly string[], at: PictureRef, g: Galleries, src: DragSource): DropTarget[] {
  const starts = new Set<number>();
  const fence = fenceTracker();
  const all = chunks(lines);
  for (const c of all) starts.add(c.start);
  for (let i = 0; i < lines.length; i++) {
    const wasOpen = fence.open;
    fence.line(lines[i]);
    if (!wasOpen && !fence.open && i >= editorBodyStart(lines) && /^#{1,6}\s/.test(lines[i])) starts.add(i);
  }
  // The end: just after the last block, so blank lines at the very end stay there.
  if (all.length) starts.add(all[all.length - 1].end + 1);
  const out: DropTarget[] = [...starts].sort((a, b) => a - b).map((line) => ({ kind: "line", line }));
  // A picture that stands alone (floated, centred, pw:solo) would not join a gallery.
  const own = parseImageLine(lines[at.line], true)?.[0];
  if (g && !(src.kind === "single" && own && standsAlone(own.params))) {
    for (const run of findImageRuns(lines, g.sameLine)) {
      for (let gap = 0; gap <= run.embeds.length; gap++) out.push({ kind: "gap", line: run.startLine, gap });
    }
  }
  return out;
}

/** The note after dropping the picture at `target`, with the line it is on; null when nothing changes. */
export function drop(lines: readonly string[], at: PictureRef, g: Galleries, src: DragSource, target: DropTarget): { lines: string[]; line: number } | null {
  const text = lines[at.line];
  const span = findEmbedSpans(text)[at.index];
  const embed = text.slice(span.from, span.to);
  let out: { lines: string[]; line: number };
  if (target.kind === "line") {
    if (src.kind === "single") return moveLine(lines, at, g, target.line);
    const { rest, map } = cutPicture(lines, at, src.run);
    out = setDown(rest, target.line > at.line ? map(target.line) : target.line, embed);
  } else {
    const run = g ? findImageRuns(lines, g.sameLine).find((r) => r.startLine === target.line) : undefined;
    if (!run || target.gap < 0 || target.gap > run.embeds.length) return null;
    // Put the picture in first, then take it out of where it was, found again in the changed note.
    const before = target.gap < run.embeds.length ? pictureInBlock(lines, run.startLine, run.endLine, target.gap) : null;
    const after = target.gap > 0 ? pictureInBlock(lines, run.startLine, run.endLine, target.gap - 1) : null;
    const added = [...lines];
    let from = at;
    let line: number;
    if (after && before && after.line === before.line) {
      // Between two pictures sharing a line: on that line, between them.
      const end = findEmbedSpans(added[after.line])[after.index].to;
      added[after.line] = `${added[after.line].slice(0, end)} ${embed}${added[after.line].slice(end)}`;
      line = after.line;
      if (at.line === after.line && at.index > after.index) from = { line: at.line, index: at.index + 1 };
    } else {
      // Otherwise on a line of its own, after the line of the picture before it (or before the first).
      line = after ? after.line + 1 : before!.line;
      added.splice(line, 0, embed);
      if (at.line >= line) from = { line: at.line + 1, index: at.index };
    }
    if (src.kind === "single") {
      const { rest, map } = liftLine(added, from, g);
      out = { lines: rest, line: line > from.line ? map(line) : line };
    } else {
      const own = runAt(added, from.line, g);
      if (!own) return null;
      const { rest, map } = cutPicture(added, from, own);
      out = { lines: rest, line: line > from.line ? map(line) : line };
    }
  }
  return same(out.lines, lines) ? null : out;
}

/**
 * The places the dragged picture can be dropped, leaving out any where the drop would change nothing
 * (just above or below a single picture, or either side of a gallery picture in its own gallery):
 * - before a line: between two blocks (paragraphs, galleries, pictures, lists, quotes, whole code
 *   blocks), before a heading, or after the last block. The picture lands on its own line with a blank
 *   line on each side.
 * - in a gap of a gallery: it joins the gallery there as one more embed. Not for a single picture that
 *   stands alone (floated, centred or pw:solo), which would not join it.
 * Empty when the picture cannot be dragged (a collage, list, quote or code picture, or one sharing its
 * line with text).
 */
export function dropTargets(lines: readonly string[], at: PictureRef, g: Galleries): DropTarget[] {
  const src = dragSource(lines, at, g);
  if (!src) return [];
  // Worked out without trying every drop in full (PAT-168): taking the picture out is the same for every
  // line target, so it is done once; and joining another gallery always changes the note, as that gallery
  // gains a picture. Only gaps of the picture's own gallery are tried as a drop.
  const lifted = src.kind === "single" ? liftLine(lines, at, g) : cutPicture(lines, at, src.run);
  const span = findEmbedSpans(lines[at.line])[at.index];
  const text = src.kind === "single" ? lines[at.line] : lines[at.line].slice(span.from, span.to);
  return candidates(lines, at, g, src).filter((t) => {
    if (t.kind === "line") return !same(setDown(lifted.rest, t.line > at.line ? lifted.map(t.line) : t.line, text).lines, lines);
    if (src.kind === "gallery" && t.line === src.run.startLine) return drop(lines, at, g, src, t) !== null;
    return true;
  });
}

/**
 * Drop the dragged picture at `target` (one of `dropTargets`), with the line it is on afterwards.
 * Only that picture's embed moves. Null when it cannot be dragged there or nothing would change.
 */
export function dropPicture(lines: readonly string[], at: PictureRef, g: Galleries, target: DropTarget): { lines: string[]; line: number } | null {
  const src = dragSource(lines, at, g);
  if (!src) return null;
  const known = candidates(lines, at, g, src).some((t) => t.kind === target.kind && t.line === target.line && (t.kind === "line" || (target.kind === "gap" && t.gap === target.gap)));
  return known ? drop(lines, at, g, src, target) : null;
}

/** A collage a dragged picture can be dropped onto (PAT-156): its first (header) and last line. */
export interface CollageTarget { startLine: number; endLine: number }

/**
 * The collages the dragged picture can be dropped onto: every collage in the note's body that has a
 * layout for one more picture (fewer than `maxCount`). Empty when the picture cannot be dragged.
 */
export function collageDropTargets(lines: readonly string[], at: PictureRef, g: Galleries, maxCount: number): CollageTarget[] {
  if (!dragSource(lines, at, g)) return [];
  const out: CollageTarget[] = [];
  const code = codeLines(lines);
  for (let i = 0; i < lines.length; i++) {
    const c = collageAt(lines, i, code);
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
export function moveIntoCollage(lines: readonly string[], at: PictureRef, g: Galleries, collage: CollageTarget, collageText: string, embed: string): string[] | null {
  const src = dragSource(lines, at, g);
  const b = readBlockLines([...lines], collage.startLine, g?.sameLine ?? false);
  if (!src || b?.kind !== "collage" || b.startLine !== collage.startLine || b.endLine !== collage.endLine) return null;
  if (at.line >= collage.startLine && at.line <= collage.endLine) return null;
  // The picture moves only if the draft holds more copies of its embed than the collage had: a collage that
  // already showed the same picture, with the dropped copy removed in the draft, leaves it where it was (PAT-161).
  const copies = (text: string) => findEmbedSpans(text).filter((s) => s.text === embed).length;
  const moves = copies(collageText) > copies(lines.slice(collage.startLine, collage.endLine + 1).join("\n"));
  const lift = (from: readonly string[]) => (src.kind === "single" ? liftLine(from, at, g).rest : cutPicture(from, at, src.run).rest);
  const write = (from: readonly string[]) => replaceLines(from, collage.startLine, collage.endLine, collageText.split("\n"));
  // The later of the two is changed first, so the earlier one's lines stay where they were.
  const out = !moves ? write(lines) : at.line > collage.endLine ? write(lift(lines)) : lift(write(lines));
  return same(out, lines) ? null : out;
}
