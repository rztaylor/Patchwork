// Live Preview: mark the editor of a note with `patchwork: false`, so features drawn by CSS alone (the
// height limit for single pictures, the collage callout's hidden border and title) leave that note as
// Obsidian draws it, and collages already drawn there are put back as plain callouts. Reading view
// marks its sections the same way from a post-processor.
import { EditorState } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { headLines } from "../core/frontmatter";
import { isDisabledByFrontmatter } from "../core/noteSettings";
import { NOTE_OFF_CLASS } from "../core/noteSettings";
import { nextFrame } from "../dom";


/** Reads only the note's head (through its frontmatter), not the whole document. */
const isOff = (state: EditorState) =>
  isDisabledByFrontmatter(headLines(state.doc.lines, (i) => state.doc.line(i + 1).text));

const OFF: Record<string, string> = { class: NOTE_OFF_CLASS };
const ON: Record<string, string> = {};

export const noteSwitchAttributes = EditorView.editorAttributes.compute(["doc"], (state) =>
  isOff(state) ? OFF : ON);

/**
 * Calls `onSwitch` with the editor after its note is turned off or on. Live Preview keeps a collage's
 * callout element while its text is unchanged, so the collages already drawn must be redrawn (or put
 * back) by hand. Runs on the next frame, once the editor carries its new class.
 */
export function noteSwitchWatcher(onSwitch: (view: EditorView) => void) {
  return ViewPlugin.fromClass(class {
    private cancel: (() => void) | null = null;
    constructor(private view: EditorView) {}
    update(u: ViewUpdate) {
      if (!u.docChanged || this.cancel || isOff(u.startState) === isOff(u.state)) return;
      this.cancel = nextFrame(this.view.dom, () => { this.cancel = null; onSwitch(this.view); });
    }
    destroy() { this.cancel?.(); }
  });
}
