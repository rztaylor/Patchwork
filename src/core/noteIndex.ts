// Pure: one reading of a note, shared by everything that asks about its lines: what kind each line is, which
// gallery or collage it is in, and where the note's blocks start and end. A function that needs these takes a
// `NoteIndex`, not the lines, so a note already read is not read again unnoticed; it makes a new one only for a
// note it has changed. Not here: what may be done with a picture or block. No DOM, no Obsidian imports.
import { editorBodyStart, frontmatterClose } from "./frontmatter.ts";
import { type CollageHeader, isQuoted, parseCollageHeader, quoteBlockAround } from "./header.ts";
import { isCode, type LineKind, lineKinds, listItems, writingKinds } from "./noteStructure.ts";
import { findImageRuns, type ImageRun } from "./galleryRuns.ts";

/** A collage callout: its first and last line (0-based, inclusive) and its header. */
export interface CollageLines { start: number; end: number; header: CollageHeader }

/** The galleries of a note, and the lines of plain stacked pictures (see `findImageRuns`). */
export interface NoteGalleries { runs: readonly ImageRun[]; stacked: readonly number[] }

/**
 * A note's lines with what they mean, each part worked out when first asked for and then kept. It holds its
 * own copy of the lines, so it cannot be used with others: a changed note needs a new index.
 */
export class NoteIndex {
  readonly lines: readonly string[];
  /** The note's first line after its properties, as the editor reads them. */
  readonly bodyStart: number;
  private editor?: readonly LineKind[];
  private writing?: readonly LineKind[];
  private blocks?: readonly { start: number; end: number }[];
  private collages?: readonly (CollageLines | undefined)[];
  private allCollages?: readonly CollageLines[];
  private readonly galleriesBy = new Map<boolean, NoteGalleries & { at: readonly (ImageRun | undefined)[] }>();

  constructor(lines: readonly string[]) {
    this.lines = [...lines];
    this.bodyStart = editorBodyStart(this.lines);
  }

  /** What each line is as the editor draws it: for what is shown there, or may be dragged or rearranged. */
  get editorKinds(): readonly LineKind[] {
    return this.editor ??= lineKinds(this.lines, this.bodyStart);
  }

  /** What each line is for writing a new block to the note, which must be right in Reading view too (`writingKinds`). */
  get writingKinds(): readonly LineKind[] {
    // The two differ only where a first line of `---` is never closed.
    return this.writing ??= frontmatterClose(this.lines) + 1 === this.bodyStart ? this.editorKinds : writingKinds(this.lines);
  }

  /**
   * The first and last line of each block of the note's body: lines with no blank line between them, a whole code
   * fence, or a whole list item with the blank lines in it. A picture may be set down between any two.
   */
  get chunks(): readonly { start: number; end: number }[] {
    if (this.blocks) return this.blocks;
    const out: { start: number; end: number }[] = [];
    let start = -1;
    this.editorKinds.forEach((kind, i) => {
      if (kind === "properties") return;
      if (kind === "blank") {
        if (start >= 0) out.push({ start, end: i - 1 });
        start = -1;
      } else if (start < 0) start = i;
    });
    if (start >= 0) out.push({ start, end: this.lines.length - 1 });
    const items = listItems(this.lines, this.editorKinds);
    const whole: { start: number; end: number }[] = [];
    let n = 0;
    for (const chunk of out) {
      while (n < items.length && items[n].end < chunk.start) n++;
      // Starting below an item's first line, it is more of the block that item is in.
      if (whole.length && n < items.length && items[n].start < chunk.start) whole[whole.length - 1].end = chunk.end;
      else whole.push(chunk);
    }
    return this.blocks = whole;
  }

  /** The note's galleries; `sameLine` as for `findImageRuns`. */
  galleries(sameLine: boolean): NoteGalleries {
    return this.galleryLines(sameLine);
  }

  /** The gallery line `line` is in. */
  galleryAt(line: number, sameLine: boolean): ImageRun | undefined {
    return this.galleryLines(sameLine).at[line];
  }

  private galleryLines(sameLine: boolean) {
    let found = this.galleriesBy.get(sameLine);
    if (!found) {
      const stacked: number[] = [];
      const runs = findImageRuns(this.lines, sameLine, stacked, this.editorKinds);
      const at: ImageRun[] = [];
      for (const run of runs) for (let i = run.startLine; i <= run.endLine; i++) at[i] = run;
      found = { runs, stacked, at };
      this.galleriesBy.set(sameLine, found);
    }
    return found;
  }

  /**
   * The collage callout whose quote block holds line `line`. Undefined when the line is not quoted, the quote
   * block is not a collage, or the line is code or frontmatter, where a collage written as an example is not
   * one (PAT-158). The one place that finds a collage's extent in a note (PAT-162).
   */
  collageAt(line: number): CollageLines | undefined {
    this.collages ??= this.findCollages();
    return isCode(this.editorKinds[line]) ? undefined : this.collages[line];
  }

  /** The note's collages, in order. */
  get collageList(): readonly CollageLines[] {
    return this.allCollages ??= [...new Set(this.lines.map((_, i) => this.collageAt(i)))].filter((c) => c !== undefined);
  }

  /** The collage each line is in by its quote markers alone, code or not. */
  private findCollages(): CollageLines[] {
    const at: CollageLines[] = [];
    for (let i = 0; i < this.lines.length; i++) {
      if (!isQuoted(this.lines[i])) continue;
      const { start, end } = quoteBlockAround(this.lines, i)!;
      const header = parseCollageHeader(this.lines[start]);
      const collage = header && { start, end, header };
      if (collage) for (let l = start; l <= end; l++) at[l] = collage;
      i = end;
    }
    return at;
  }
}
