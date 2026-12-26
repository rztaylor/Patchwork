// Pure: change which pictures belong together, and where a single picture sits in the note. Every
// action only adds or removes blank lines, breaks a line between two pictures, or moves a whole line,
// so the note stays plain markdown. No DOM, no Obsidian imports.
import { removePicture, type TemplateCount } from "./arrange.ts";
import { type BlockKind, readBlockLines } from "./block.ts";
import { blankAfter, convertPadding, splitCollage } from "./convert.ts";
import { editorBodyStart } from "./frontmatter.ts";
import { collageBody, collageTitle } from "./header.ts";
import { blank, chunks, cutOut, cutRun, type Galleries, indexInBlock, movable, moveLine, ownBlock, type PictureRef, replaceLines, runAt } from "./noteLines.ts";
import { findEmbedSpans, parseImageLine } from "./params.ts";

export type PictureAction = "split" | "takeOut" | "moveToStart" | "moveToEnd" | "joinAbove" | "joinBelow" | "moveUp" | "moveDown";

/** Split a gallery before the picture, or a collage into two collages. Null for the first picture. */
function split(lines: string[], at: PictureRef, g: Galleries): string[] | null {
  const block = readBlockLines(lines, at.line, g?.sameLine ?? false);
  if (block?.kind === "collage") {
    const text = lines.slice(block.startLine, block.endLine + 1).join("\n");
    const i = indexInBlock(lines, block.startLine, at);
    const parts = i > 0 ? splitCollage(text, [i, findEmbedSpans(text).length - i]) : null;
    if (!parts) return null;
    return replaceLines(lines, block.startLine, block.endLine, (parts + blankAfter(lines[block.endLine + 1])).split("\n"));
  }
  const run = runAt(lines, at.line, g);
  if (!run) return null;
  const i = indexInBlock(lines, run.startLine, at);
  return i > 0 ? replaceLines(lines, run.startLine, run.endLine, cutRun(lines, run, [i])) : null;
}

/**
 * Take a picture out of its gallery: the other pictures stay one gallery, in their order, and the
 * picture is set down on its own line just after it. A gallery of two is only split, so its two
 * pictures keep their order.
 */
function takeOut(lines: string[], at: PictureRef, g: Galleries): string[] | null {
  const run = runAt(lines, at.line, g);
  if (!run) return null;
  const i = indexInBlock(lines, run.startLine, at);
  if (i === run.embeds.length - 1 || run.embeds.length === 2) {
    return replaceLines(lines, run.startLine, run.endLine, cutRun(lines, run, [Math.max(i, 1)]));
  }
  const { gallery, picture } = cutOut(lines, run, at);
  const tail = blankAfter(lines[run.endLine + 1]) ? [""] : [];
  return replaceLines(lines, run.startLine, run.endLine, [...gallery, "", picture, ...tail]);
}

/**
 * Move a gallery picture to the start or end of its gallery, on a line of its own; the others keep
 * their order. Null when it is already there.
 */
function moveInGallery(lines: string[], at: PictureRef, g: Galleries, to: "start" | "end"): string[] | null {
  const run = runAt(lines, at.line, g);
  if (!run) return null;
  const i = indexInBlock(lines, run.startLine, at);
  if (to === "start" ? i === 0 : i === run.embeds.length - 1) return null;
  const { gallery, picture } = cutOut(lines, run, at);
  return replaceLines(lines, run.startLine, run.endLine, to === "start" ? [picture, ...gallery] : [...gallery, picture]);
}

/**
 * Join the picture (or its gallery) with the pictures above or below, when only blank lines keep them
 * apart: the blank lines go. Null unless that makes one gallery of the two.
 */
function join(lines: string[], at: PictureRef, g: Galleries, dir: -1 | 1): string[] | null {
  const own = g ? ownBlock(lines, at, g) : null;
  if (!own || !g) return null;
  let other = dir < 0 ? own.start - 1 : own.end + 1;
  if (!blank(lines[other])) return null;
  while (blank(lines[other])) other += dir;
  if (other < editorBodyStart(lines) || other >= lines.length) return null;
  const [from, to] = dir < 0 ? [other + 1, own.start - 1] : [own.end + 1, other - 1];
  const out = [...lines.slice(0, from), ...lines.slice(to + 1)];
  const removed = to - from + 1;
  const ownLine = dir < 0 ? own.start - removed : own.start;
  const otherLine = dir < 0 ? other : other - removed;
  const joined = runAt(out, ownLine, g);
  return joined && joined.startLine <= otherLine && otherLine <= joined.endLine ? out : null;
}

/**
 * Move a single picture (a line holding only that picture, in no gallery or quote) past the block above
 * or below it (moveUp or moveDown), with the line the picture is on afterwards, for the cursor to follow
 * it. It lands with a blank line on each side, so it joins nothing, and where it was the lines left
 * behind are kept apart if they would otherwise become one gallery. Null when there is nothing to pass.
 */
export function movePicture(lines: readonly string[], at: PictureRef, g: Galleries, dir: -1 | 1): { lines: string[]; line: number } | null {
  return move([...lines], at, g, dir);
}

function move(lines: string[], at: PictureRef, g: Galleries, dir: -1 | 1): { lines: string[]; line: number } | null {
  if (!movable(lines, at, g)) return null;
  const all = chunks(lines);
  let near = at.line + dir;
  while (blank(lines[near])) near += dir;
  const target = all.find((c) => c.start <= near && near <= c.end);
  if (!target) return null;
  // Moving down, the picture goes before the line after the block it passes; moving up, before that block.
  return moveLine(lines, at, g, dir > 0 ? target.end + 1 : target.start);
}

/**
 * The one picture a collage holds, when it holds nothing else: no other text and no title, on its header
 * or on a header left inside by joining. Null otherwise, so taking it out of the callout drops nothing.
 */
function onlyPicture(collage: string): string | null {
  const body = collageBody(collage);
  if (body?.length !== 1 || !parseImageLine(body[0].line)) return null;
  return collage.split("\n").some((line) => collageTitle(line)) ? null : body[0].line.trim();
}

/**
 * The note's lines with the picture `at` removed from its gallery or collage; null for a single picture.
 * Only the embed goes, never the file. A gallery left with one picture is that picture alone. A collage
 * whose layout no longer fits switches to Auto, as the editor's Remove does. A collage left with one
 * picture and nothing else becomes that picture, out of the callout (PAT-141), with a blank line between
 * it and text beside it; one with a title or other text stays a collage, so no words go (PAT-216).
 */
export function removeFromBlock(lines: readonly string[], at: PictureRef, galleries: Galleries, countOf: TemplateCount): string[] | null {
  const copy = [...lines];
  if (at.line < editorBodyStart(copy) || at.line >= copy.length) return null;
  if (at.index < 0 || at.index >= findEmbedSpans(copy[at.line]).length) return null;
  const block = readBlockLines(copy, at.line, galleries?.sameLine ?? false);
  if (block?.kind === "collage") {
    const text = copy.slice(block.startLine, block.endLine + 1).join("\n");
    const after = removePicture(text, indexInBlock(copy, block.startLine, at), countOf);
    const picture = onlyPicture(after);
    const { pre, post } = convertPadding("gallery", copy[block.startLine - 1], copy[block.endLine + 1]);
    const by = picture === null ? after : pre + picture + post;
    return replaceLines(copy, block.startLine, block.endLine, by.split("\n"));
  }
  const run = runAt(copy, at.line, galleries);
  if (!run) return null;
  return replaceLines(copy, run.startLine, run.endLine, cutOut(copy, run, at).gallery);
}

/**
 * The note's lines after `action` on the picture `at`, or null when the action does not apply there
 * (so it is not offered). The lines passed in are never changed.
 */
export function applyPictureAction(lines: readonly string[], at: PictureRef, action: PictureAction, galleries: Galleries): string[] | null {
  const copy = [...lines];
  if (at.line < editorBodyStart(copy) || at.line >= copy.length) return null;
  if (at.index < 0 || at.index >= findEmbedSpans(copy[at.line]).length) return null;
  switch (action) {
    case "split": return split(copy, at, galleries);
    case "takeOut": return takeOut(copy, at, galleries);
    case "moveToStart": return moveInGallery(copy, at, galleries, "start");
    case "moveToEnd": return moveInGallery(copy, at, galleries, "end");
    case "joinAbove": return join(copy, at, galleries, -1);
    case "joinBelow": return join(copy, at, galleries, 1);
    case "moveUp": return move(copy, at, galleries, -1)?.lines ?? null;
    case "moveDown": return move(copy, at, galleries, 1)?.lines ?? null;
  }
}

/**
 * The actions that apply to the picture, each with the note's lines after it. An action whose result is
 * the same as an earlier one's is left out (splitting before a gallery's last picture is taking it out).
 */
export function pictureActions(lines: readonly string[], at: PictureRef, galleries: Galleries, only: readonly PictureAction[] = ALL_ACTIONS): { action: PictureAction; lines: string[] }[] {
  const out: { action: PictureAction; lines: string[] }[] = [];
  const seen = new Set<string>();
  // Move out is tried before Split, so where they give the same note the one dropped is the Split.
  // `only` is applied first, so an action left out never hides one that is kept.
  for (const action of ALL_ACTIONS) {
    if (!only.includes(action)) continue;
    const result = applyPictureAction(lines, at, action, galleries);
    if (!result) continue;
    const key = result.join("\n");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ action, lines: result });
  }
  // Shown from the smallest change to the largest: moves within the block, then the ones that change
  // which pictures make up a block (Move out, Split, Join). Edit and Remove follow, in the menu.
  return out.sort((a, b) => MENU_ORDER.indexOf(a.action) - MENU_ORDER.indexOf(b.action));
}

const ALL_ACTIONS: readonly PictureAction[] = ["takeOut", "split", "moveToStart", "moveToEnd", "joinAbove", "joinBelow", "moveUp", "moveDown"];

/**
 * The actions the picture menu offers (PAT-157): those that change which pictures make up a block.
 * Moves (up, down, to the start or end of a gallery, out of it) are left to dragging the picture by its
 * grip, and to their commands.
 */
export const MENU_ACTIONS = ["split", "joinAbove", "joinBelow"] as const satisfies readonly PictureAction[];

export type MenuAction = (typeof MENU_ACTIONS)[number];

const MENU_ORDER: readonly PictureAction[] = ["moveToStart", "moveToEnd", "moveUp", "moveDown", "takeOut", "split", "joinAbove", "joinBelow"];

/** What kind of block the picture is in, for wording the actions. */
export function pictureBlockKind(lines: readonly string[], at: PictureRef, galleries: Galleries): BlockKind | "single" {
  const copy = [...lines];
  const block = readBlockLines(copy, at.line, galleries?.sameLine ?? false);
  if (block?.kind === "collage") return "collage";
  return runAt(copy, at.line, galleries) ? "gallery" : "single";
}
