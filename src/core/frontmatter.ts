// Where a note's frontmatter (its properties block) ends: the one place that decides it. Pure, no DOM.
//
// Obsidian reads a first line of `---` that nothing closes two ways, and the plugin follows each:
// - Its properties (and Reading view) need a closing `---`: without one the note has no properties,
//   and Reading view draws the line as a divider. Use `frontmatterClose` and `frontmatterLines`.
// - Its editor (Live Preview) takes the rest of the note as properties, shown as plain text with no
//   pictures drawn. Anything that reads the note's lines to draw in the editor uses `editorBodyStart`.

const FENCE = "---";

/**
 * The line index of the frontmatter's closing `---`, or -1 when the note has no frontmatter (the first
 * line is not `---`, or nothing closes it). Spaces around either `---` are allowed.
 */
export function frontmatterClose(lines: readonly string[]): number {
  if (lines.length === 0 || lines[0].trim() !== FENCE) return -1;
  for (let i = 1; i < lines.length; i++) if (lines[i].trim() === FENCE) return i;
  return -1;
}

/**
 * The first line the editor shows as the note's body: after the closing `---`, 0 without frontmatter,
 * and past the end when a first line of `---` is never closed (the editor shows it all as properties).
 */
export function editorBodyStart(lines: readonly string[]): number {
  if (lines.length === 0 || lines[0].trim() !== FENCE) return 0;
  const close = frontmatterClose(lines);
  return close < 0 ? lines.length : close + 1;
}

/** The lines between the frontmatter's opening and closing `---` (none when the note has no frontmatter). */
export function frontmatterLines(lines: readonly string[]): string[] {
  const close = frontmatterClose(lines);
  return close < 0 ? [] : lines.slice(1, close);
}

/**
 * The note's first lines, up to and including the line that settles where its frontmatter ends (its
 * closing `---`, the first line when that is not `---`, or the last line). Lets a caller with a long
 * document read only its head; `frontmatterClose` gives the same answer on these as on the whole note.
 */
export function headLines(count: number, lineAt: (i: number) => string): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const text = lineAt(i);
    out.push(text);
    if (i === 0 ? text.trim() !== FENCE : text.trim() === FENCE) break;
  }
  return out;
}
