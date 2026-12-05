// Live Preview: mark the editor of a note with `patchwork: false`, so features drawn by CSS alone (the
// height limit for single pictures) leave that note as Obsidian draws it. Reading view marks its
// sections the same way from a post-processor.
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { isDisabledByFrontmatter } from "../core/params";

/** Class on a note's editor or rendered section when the note turns Patchwork off. */
export const NOTE_OFF_CLASS = "pthwk-off";

/** The note's frontmatter lines (up to its closing `---`), without splitting the whole document. */
function frontmatterLines(state: EditorState): string[] {
  const doc = state.doc;
  const lines: string[] = [];
  for (let i = 1; i <= doc.lines; i++) {
    const text = doc.line(i).text;
    lines.push(text);
    if (i === 1 ? text.trim() !== "---" : text.trim() === "---") break;
  }
  return lines;
}

const OFF: Record<string, string> = { class: NOTE_OFF_CLASS };
const ON: Record<string, string> = {};

export const noteSwitchAttributes = EditorView.editorAttributes.compute(["doc"], (state) =>
  isDisabledByFrontmatter(frontmatterLines(state)) ? OFF : ON);
